import React, { useState, useCallback, useContext, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { NotificationContext } from '../context/NotificationContext';
import { 
  View, 
  Text, 
  StyleSheet, 
  SafeAreaView, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  ScrollView,
  Linking
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';

const COLORS = { 
  background: '#F8FAFC', surface: '#FFFFFF', primary: '#0ea5e9', 
  text: '#0F172A', textMuted: '#64748B', error: '#ef4444', 
  border: '#E2E8F0', success: '#4ade80', info: '#60a5fa', warning: '#f59e0b'
};

const SIZES = { small: 12, font: 14, medium: 16, large: 20, title: 28 };
const PAGE_SIZE = 20;

const getNotificationVisual = (item) => {
  let iconName = 'notifications';
  let iconColor = COLORS.primary;
  let iconBgColor = `${COLORS.primary}15`;

  const titleLower = (item?.title || '').toLowerCase();

  if (titleLower.includes('đặt') || titleLower.includes('booking')) {
    iconName = 'car-sport';
    iconColor = COLORS.info;
    iconBgColor = `${COLORS.info}15`;
  } else if (titleLower.includes('thành công') || titleLower.includes('hoàn thành')) {
    iconName = 'checkmark-circle';
    iconColor = COLORS.success;
    iconBgColor = `${COLORS.success}15`;
  } else if (titleLower.includes('hủy')) {
    iconName = 'close-circle';
    iconColor = COLORS.error;
    iconBgColor = `${COLORS.error}15`;
  } else if (titleLower.includes('thanh toán')) {
    iconName = 'card';
    iconColor = COLORS.warning;
    iconBgColor = `${COLORS.warning}15`;
  }

  return { iconName, iconColor, iconBgColor };
};

const formatNotificationTime = (localDateTimeString) => {
  if (!localDateTimeString) return 'Vừa xong';

  // Xử lý chuỗi LocalDateTime từ Java (VD: "2026-06-02T13:51:27.123")
  // Replace '-' bằng '/' để an toàn trên JSC/iOS cũ
  let safeString = localDateTimeString;
  if (typeof localDateTimeString === 'string') {
    safeString = localDateTimeString.split('.')[0].replace(/-/g, '/').replace('T', ' ');
  }
  const date = new Date(safeString);
  if (isNaN(date.getTime())) return localDateTimeString.substring(0, 10);

  const now = new Date();
  const diffMs = now - date;

  if (diffMs < 60000) return 'Vừa xong';

  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 60) return `${diffMins} phút trước`;

  const diffHrs = Math.floor(diffMs / 3600000);
  if (diffHrs < 24) return `${diffHrs} giờ trước`;

  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 1) return 'Hôm qua';
  if (diffDays < 7) return `${diffDays} ngày trước`;

  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const resolveNotificationDeeplink = (item) => {
  if (!item) return null;

  let metadata = {};
  try {
    metadata = typeof item.metadata === 'string' ? JSON.parse(item.metadata) : (item.metadata || {});
  } catch (e) {
    console.log('Error parsing notification metadata', e);
  }

  const notiType = metadata.type || item.type;
  const titleLower = (item.title || '').toLowerCase();
  const targetRequestId = metadata.tripRequestId || metadata.requestId;

  // 0. Phương tiện bị admin từ chối -> mở thẳng thông tin xe để sửa và gửi duyệt lại
  if (notiType === 'VEHICLE_REJECTED') {
    return { screen: 'Profile', params: { openVehicleModal: true }, label: 'Cập nhật thông tin xe' };
  }

  // A. Chợ khách (Trip Request, lời mời, từ chối, chấp nhận lời mời)
  if (
    notiType === 'TRIP_REQUEST_CREATED' ||
    notiType === 'TRIP_REQUEST_INVITATION_REJECTED' ||
    notiType === 'MARKETPLACE_INVITATION_ACCEPTED' ||
    targetRequestId
  ) {
    return {
      screen: 'Marketplace',
      params: {
        targetRequestId: targetRequestId || metadata.id,
        startProvinceId: metadata.startProvinceId,
        endProvinceId: metadata.endProvinceId,
      },
      label: 'Xem trên Chợ khách',
    };
  }

  // B. Yêu cầu đặt chỗ mới hoặc đổi lộ trình chờ duyệt -> Màn hình Dashboard
  if (
    notiType === 'BOOKING_WAITING_APPROVAL' ||
    notiType === 'BOOKING_MODIFICATION_REQUESTED' ||
    titleLower.includes('yêu cầu đặt xe') ||
    titleLower.includes('chờ duyệt') ||
    titleLower.includes('đổi điểm đón') ||
    titleLower.includes('lộ trình')
  ) {
    // Có tripId -> mở thẳng chi tiết chuyến (nơi duyệt/từ chối khách & duyệt đổi lộ trình)
    if (metadata.tripId) {
      return {
        screen: 'DriverTrips',
        params: { tripId: metadata.tripId, openAt: Date.now() },
        label: 'Xem & duyệt yêu cầu',
      };
    }
    return { screen: 'Dashboard', label: 'Xem trên Trang chủ' };
  }

  // C. Đặt chỗ xác nhận, hoàn thành, hủy -> Màn Quản lý chuyến xe (DriverTrips)
  if (
    notiType === 'BOOKING_CONFIRMED' ||
    notiType === 'BOOKING_CANCELLED' ||
    notiType === 'BOOKING_COMPLETED' ||
    titleLower.includes('đặt') ||
    titleLower.includes('chuyến đi') ||
    metadata.tripId
  ) {
    return {
      screen: 'DriverTrips',
      params: { tripId: metadata.tripId, openAt: Date.now() },
      label: 'Xem chuyến đi',
    };
  }

  // D. Deeplink URL nếu có
  const externalUrl = item.deeplink || metadata.deeplink;
  if (externalUrl) {
    return { url: externalUrl, label: 'Mở liên kết' };
  }

  return null;
};

const NotificationItem = ({ item, onPress }) => {
  const isRead = item.status === 'READ' || item.isRead === true;
  const { iconName, iconColor, iconBgColor } = getNotificationVisual(item);

  return (
    <TouchableOpacity 
      style={[styles.notiCard, !isRead && styles.notiCardUnread]} 
      onPress={() => onPress(item)}
      activeOpacity={0.85}
    >
      <View style={[styles.iconBox, { backgroundColor: iconBgColor }]}>
        <Ionicons name={iconName} size={22} color={iconColor} />
      </View>
      <View style={styles.contentBox}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, !isRead && styles.titleUnread]} numberOfLines={1}>
            {item.title || 'Thông báo hệ thống'}
          </Text>
          <Text style={[styles.time, !isRead && styles.timeUnread]}>{formatNotificationTime(item.createdAt)}</Text>
        </View>
        <Text style={[styles.message, !isRead && styles.messageUnread]}>
          {item.content || item.message || ''}
        </Text>
      </View>
      {!isRead && <View style={styles.unreadDot} />}
    </TouchableOpacity>
  );
};

const NotificationsScreen = ({ navigation }) => {
  const {
    notifications,
    setNotifications,
    fetchNotifications: loadNotificationsFromContext,
    decrementUnreadCount,
    clearUnreadCount,
    fetchUnreadCount,
  } = useContext(NotificationContext) || {};
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const loadingMoreRef = useRef(false);
  const hasNotificationsRef = useRef(false);
  hasNotificationsRef.current = Boolean(notifications && notifications.length > 0);

  const fetchNotifications = useCallback(async (pageToLoad = 0, isRefresh = false) => {
    if (pageToLoad === 0) {
      if (isRefresh) setRefreshing(true);
      else if (!hasNotificationsRef.current) setLoading(true);
    } else {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
    }

    try {
      if (loadNotificationsFromContext) {
        const result = await loadNotificationsFromContext(pageToLoad, PAGE_SIZE);
        setPage(pageToLoad);
        setHasMore(Boolean(result?.hasNext));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [loadNotificationsFromContext]);

  const handleLoadMore = useCallback(() => {
    if (loading || refreshing || loadingMoreRef.current || !hasMore) return;
    fetchNotifications(page + 1);
  }, [loading, refreshing, hasMore, page, fetchNotifications]);

  useFocusEffect(
    useCallback(() => {
      fetchNotifications(0);
      if (fetchUnreadCount) fetchUnreadCount();
    }, [fetchNotifications, fetchUnreadCount])
  );

  const handlePress = async (item) => {
    const isRead = item.status === 'READ' || item.isRead === true;

    // 1. Chuyển trạng thái đã đọc nếu chưa đọc
    if (!isRead) {
      setNotifications(prev => prev.map(n => n.id === item.id ? { ...n, status: 'READ', isRead: true } : n));
      if (decrementUnreadCount) decrementUnreadCount();
      apiService.markNotificationRead(item.id).catch(error => {
        console.log('Mark read error', error);
      });
    }

    // 2. Không mở popup chi tiết: có màn liên quan thì chuyển thẳng tới đó, không thì chỉ đánh dấu đã đọc
    const deeplink = resolveNotificationDeeplink(item);
    if (deeplink) handleNavigateDeeplink(deeplink);
  };

  const handleNavigateDeeplink = async (deeplink) => {
    if (!deeplink) return;
    setSelectedNotification(null);

    if (deeplink.screen) {
      navigation.navigate(deeplink.screen, deeplink.params);
    } else if (deeplink.url) {
      try {
        const supported = await Linking.canOpenURL(deeplink.url);
        if (supported) {
          await Linking.openURL(deeplink.url);
        } else {
          Alert.alert('Lỗi', 'Không thể mở liên kết này.');
        }
      } catch (e) {
        console.log('Open deeplink error', e);
      }
    }
  };

  const handleMarkAllRead = async () => {
    const unreadExists = notifications.some(n => n.status !== 'READ' && !n.isRead);
    if (!unreadExists) return;
    
    Alert.alert("Đánh dấu đã đọc", "Đánh dấu tất cả thông báo là đã đọc?", [
      { text: "Hủy", style: "cancel" },
      { 
        text: "Đồng ý", 
        onPress: async () => {
          const old = [...notifications];
          setNotifications(prev => prev.map(n => ({ ...n, status: 'READ', isRead: true })));
          if (clearUnreadCount) clearUnreadCount();
          try {
            await apiService.markAllNotificationsRead();
          } catch (error) {
            setNotifications(old);
            Alert.alert("Lỗi", "Không thể cập nhật. Vui lòng thử lại.");
          }
        }
      }
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View>
            <Text style={styles.headerSub}>RIDEUP</Text>
            <Text style={styles.headerTitle}>Thông báo</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.markAllBtn} onPress={handleMarkAllRead}>
          <Ionicons name="checkmark-done-outline" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => String(item.id)}
          renderItem={({ item }) => <NotificationItem item={item} onPress={handlePress} />}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchNotifications(0, true)}
              tintColor={COLORS.primary}
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={COLORS.primary} />
                <Text style={styles.footerText}>Đang tải thêm thông báo...</Text>
              </View>
            ) : !hasMore && notifications?.length > 0 ? (
              <View style={styles.footerEnd}>
                <Text style={styles.footerEndText}>Đã hiển thị tất cả thông báo</Text>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="notifications-off-outline" size={60} color={COLORS.border} />
              <Text style={styles.emptyTitle}>Chưa có thông báo nào</Text>
              <Text style={styles.emptySubtitle}>Khi có cập nhật mới về chuyến đi, chúng tôi sẽ báo cho bạn tại đây.</Text>
            </View>
          }
        />
      )}
      {/* POPUP CHI TIẾT THÔNG BÁO */}
      {(() => {
        const visual = selectedNotification ? getNotificationVisual(selectedNotification) : null;
        const deeplink = selectedNotification ? resolveNotificationDeeplink(selectedNotification) : null;
        return (
          <Modal
            visible={!!selectedNotification}
            transparent
            animationType="fade"
            onRequestClose={() => setSelectedNotification(null)}
          >
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setSelectedNotification(null)}
            >
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => {}}
                style={styles.modalCard}
              >
                {selectedNotification && (
                  <>
                    <View style={styles.modalHeader}>
                      <View style={styles.modalHeaderLeft}>
                        <View style={[styles.modalIconBox, { backgroundColor: visual.iconBgColor }]}>
                          <Ionicons name={visual.iconName} size={22} color={visual.iconColor} />
                        </View>
                        <View>
                          <Text style={styles.modalHeaderLabel}>CHI TIẾT THÔNG BÁO</Text>
                          <Text style={styles.modalTime}>{formatNotificationTime(selectedNotification.createdAt)}</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={styles.modalCloseIconBtn}
                        onPress={() => setSelectedNotification(null)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Ionicons name="close" size={20} color={COLORS.textMuted} />
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.modalTitle}>
                      {selectedNotification.title || 'Thông báo hệ thống'}
                    </Text>

                    <ScrollView style={styles.modalMessageScroll} showsVerticalScrollIndicator>
                      <Text style={styles.modalMessage}>
                        {selectedNotification.content || selectedNotification.message || 'Không có nội dung chi tiết.'}
                      </Text>
                    </ScrollView>

                    <View style={styles.modalFooter}>
                      <TouchableOpacity
                        style={[styles.modalCloseBtn, !deeplink && styles.modalCloseBtnFull]}
                        onPress={() => setSelectedNotification(null)}
                      >
                        <Text style={styles.modalCloseBtnText}>Đóng</Text>
                      </TouchableOpacity>

                      {deeplink && (
                        <TouchableOpacity
                          style={styles.modalActionBtn}
                          onPress={() => handleNavigateDeeplink(deeplink)}
                        >
                          <Text style={styles.modalActionBtnText} numberOfLines={1}>
                            {deeplink.label}
                          </Text>
                          <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </>
                )}
              </TouchableOpacity>
            </TouchableOpacity>
          </Modal>
        );
      })()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  
  // Header
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16, backgroundColor: COLORS.surface, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 4, zIndex: 10 },
  headerSub: { color: COLORS.primary, fontSize: SIZES.small, fontWeight: 'bold', letterSpacing: 1, marginBottom: 2 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  markAllBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(14, 165, 233, 0.1)', alignItems: 'center', justifyContent: 'center' },

  // List
  listContainer: { padding: 16, paddingBottom: 40 },
  
  // Item
  notiCard: { flexDirection: 'row', padding: 16, paddingRight: 24, marginBottom: 16, borderRadius: 20, backgroundColor: COLORS.surface, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.04, shadowRadius: 10, elevation: 2 },
  notiCardUnread: { backgroundColor: '#F0F9FF', borderColor: 'rgba(14, 165, 233, 0.2)', borderWidth: 1 },
  iconBox: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
  unreadDot: { position: 'absolute', top: 22, right: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary },
  contentBox: { flex: 1, justifyContent: 'center' },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  title: { flex: 1, color: COLORS.text, fontSize: 15, fontWeight: '700', paddingRight: 8 },
  titleUnread: { color: '#0369a1', fontWeight: '900' },
  message: { color: COLORS.textMuted, fontSize: 13, lineHeight: 20 },
  messageUnread: { color: '#0F172A' },
  time: { color: '#94A3B8', fontSize: 12, fontWeight: '500' },
  timeUnread: { color: COLORS.primary, fontWeight: 'bold' },

  // Empty
  emptyBox: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 40 },
  emptyTitle: { color: COLORS.text, fontSize: SIZES.large, fontWeight: 'bold', marginTop: 16, marginBottom: 8 },
  emptySubtitle: { color: COLORS.textMuted, fontSize: SIZES.font, textAlign: 'center', lineHeight: 22 },

  // Footer
  footerLoader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 16, gap: 8 },
  footerText: { color: COLORS.textMuted, fontSize: 13, fontWeight: '500' },
  footerEnd: { alignItems: 'center', paddingVertical: 16 },
  footerEndText: { color: '#94A3B8', fontSize: 12, fontWeight: '500' },

  // Detail Modal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxHeight: '80%', backgroundColor: COLORS.surface, borderRadius: 24, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 10 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modalIconBox: { width: 42, height: 42, borderRadius: 21, justifyContent: 'center', alignItems: 'center' },
  modalHeaderLabel: { fontSize: 11, fontWeight: '800', color: COLORS.primary, letterSpacing: 0.8 },
  modalTime: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  modalCloseIconBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center' },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text, lineHeight: 24, marginBottom: 12 },
  modalMessageScroll: { maxHeight: 320, marginBottom: 20 },
  modalMessage: { fontSize: 14, color: '#334155', lineHeight: 22 },
  modalFooter: { flexDirection: 'row', gap: 10 },
  modalCloseBtn: { flex: 1, paddingVertical: 13, borderRadius: 14, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  modalCloseBtnFull: { flex: 1 },
  modalCloseBtnText: { fontSize: 14, fontWeight: '700', color: COLORS.textMuted },
  modalActionBtn: { flex: 1.6, flexDirection: 'row', gap: 6, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  modalActionBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});

export default NotificationsScreen;
