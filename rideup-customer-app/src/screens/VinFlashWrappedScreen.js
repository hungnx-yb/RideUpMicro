import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Easing,
  Image,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { apiService } from '../services/apiService';
import { resolveImageUrl } from '../utils/imageUrl';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SLIDE_DURATION_MS = 6500;

const LOADING_MESSAGES = [
  'Đang gom dữ liệu chuyến đi của bạn...',
  'Đang tìm cung đường ruột...',
  'Đang tính tiền tiết kiệm & CO₂ xanh...',
  'Đang mở phong bì danh hiệu...',
];

const SLIDE_THEMES = [
  { bg: '#0A0A0F', accent: '#C7FF34', blob1: '#FF2E93', blob2: '#7B2FF7', text: '#FFFFFF', muted: 'rgba(255,255,255,0.78)' },
  { bg: '#FF2E93', accent: '#C7FF34', blob1: '#0A0A0F', blob2: '#7B2FF7', text: '#FFFFFF', muted: 'rgba(255,255,255,0.88)' },
  { bg: '#5B1AE8', accent: '#C7FF34', blob1: '#00E5FF', blob2: '#FF2E93', text: '#FFFFFF', muted: 'rgba(255,255,255,0.86)' },
  { bg: '#C7FF34', accent: '#0A0A0F', blob1: '#00E5FF', blob2: '#FF5C1A', text: '#0A0A0F', muted: 'rgba(10,10,15,0.72)' },
  { bg: '#FF5C1A', accent: '#0A0A0F', blob1: '#C7FF34', blob2: '#FF2E93', text: '#FFFFFF', muted: 'rgba(255,255,255,0.88)' },
  { bg: '#071B2E', accent: '#00E5FF', blob1: '#7B2FF7', blob2: '#C7FF34', text: '#FFFFFF', muted: 'rgba(255,255,255,0.82)' },
  { bg: '#0A0A0F', accent: '#FF2E93', blob1: '#C7FF34', blob2: '#00E5FF', text: '#FFFFFF', muted: 'rgba(255,255,255,0.82)' },
  { bg: '#0E0E14', accent: '#C7FF34', blob1: '#7B2FF7', blob2: '#FF2E93', text: '#FFFFFF', muted: 'rgba(255,255,255,0.78)' },
];

const formatVnd = (val) => {
  const num = Number(val || 0);
  return `${Math.round(num).toLocaleString('vi-VN')} đ`;
};

const formatShortDate = (iso) => {
  if (!iso) return '--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function AnimatedCounter({ value = 0, suffix = '', style, formatter }) {
  const [display, setDisplay] = useState(0);
  const animVal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const target = Number(value || 0);
    animVal.setValue(0);
    const id = animVal.addListener(({ value: v }) => {
      setDisplay(v);
    });
    Animated.timing(animVal, {
      toValue: target,
      duration: 950,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => animVal.removeListener(id);
  }, [value, animVal]);

  const text = formatter ? formatter(display) : Math.round(display).toLocaleString('vi-VN');
  return <Text style={style}>{`${text}${suffix}`}</Text>;
}

export default function VinFlashWrappedScreen({ navigation, route }) {
  const year = route?.params?.year || new Date().getFullYear();

  const [loading, setLoading] = useState(true);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [error, setError] = useState(null);
  const [wrapped, setWrapped] = useState(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sharing, setSharing] = useState(false);

  const posterRef = useRef(null);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const contentAnim = useRef(new Animated.Value(0)).current;
  const blobAnim = useRef(new Animated.Value(0)).current;
  const remainingRef = useRef(SLIDE_DURATION_MS);
  const startedAtRef = useRef(0);
  const progressValueRef = useRef(0);

  const totalSlides = SLIDE_THEMES.length;

  // Hiệu ứng nền chuyển động mềm
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blobAnim, {
          toValue: 1,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(blobAnim, {
          toValue: 0,
          duration: 3600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [blobAnim]);

  // Đổi câu chữ lúc loading
  useEffect(() => {
    if (!loading) return;
    const t = setInterval(() => {
      setLoadingMsgIdx((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 1100);
    return () => clearInterval(t);
  }, [loading]);

  // GỌI API THẬT KHI MỞ MÀN HÌNH (LAZY LOAD - KHÔNG GỌI Ở HOME)
  const fetchWrapped = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiService.getCustomerWrapped(year);
      const data = res?.data?.result;
      if (!data) {
        throw new Error('Không nhận được dữ liệu tổng kết từ hệ thống.');
      }
      setWrapped(data);
      setCurrentIndex(0);
      progressValueRef.current = 0;
      remainingRef.current = SLIDE_DURATION_MS;
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể tải VinFlash Wrapped lúc này. Vui lòng thử lại.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    fetchWrapped();
  }, [fetchWrapped]);

  // Animation vào slide mới
  useEffect(() => {
    if (loading || error || !wrapped) return;
    contentAnim.setValue(0);
    Animated.spring(contentAnim, {
      toValue: 1,
      friction: 7,
      tension: 65,
      useNativeDriver: true,
    }).start();
  }, [currentIndex, loading, error, wrapped, contentAnim]);

  const goNext = useCallback(() => {
    setCurrentIndex((prev) => {
      if (prev < totalSlides - 1) {
        progressValueRef.current = 0;
        remainingRef.current = SLIDE_DURATION_MS;
        return prev + 1;
      }
      return prev;
    });
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setCurrentIndex((prev) => {
      progressValueRef.current = 0;
      remainingRef.current = SLIDE_DURATION_MS;
      return prev > 0 ? prev - 1 : 0;
    });
  }, []);

  // Thanh progress tự động chạy (tạm dừng ở slide cuối cùng)
  useEffect(() => {
    if (loading || error || !wrapped) return;
    if (currentIndex === totalSlides - 1) {
      progressAnim.setValue(1);
      return;
    }
    if (paused) {
      progressAnim.stopAnimation((val) => {
        progressValueRef.current = val;
        const elapsed = Date.now() - startedAtRef.current;
        remainingRef.current = Math.max(200, remainingRef.current - elapsed);
      });
      return;
    }

    progressAnim.setValue(progressValueRef.current);
    startedAtRef.current = Date.now();

    const anim = Animated.timing(progressAnim, {
      toValue: 1,
      duration: remainingRef.current,
      easing: Easing.linear,
      useNativeDriver: false,
    });

    anim.start(({ finished }) => {
      if (finished) {
        progressValueRef.current = 0;
        remainingRef.current = SLIDE_DURATION_MS;
        setCurrentIndex((prev) => (prev < totalSlides - 1 ? prev + 1 : prev));
      }
    });

    return () => anim.stop();
  }, [currentIndex, paused, loading, error, wrapped, totalSlides, progressAnim]);

  const handleShare = async () => {
    if (!wrapped || !posterRef.current || sharing) return;
    setSharing(true);
    try {
      const uri = await captureRef(posterRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Không thể chia sẻ', 'Thiết bị hiện tại chưa hỗ trợ chia sẻ ảnh.');
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: `Chia sẻ VinFlash Wrapped ${wrapped.year}`,
      });
    } catch (err) {
      Alert.alert('Lỗi chia sẻ', err?.message || 'Không thể chụp và chia sẻ ảnh lúc này.');
    } finally {
      setSharing(false);
    }
  };

  const theme = SLIDE_THEMES[currentIndex] || SLIDE_THEMES[0];
  const isLightSlide = currentIndex === 3;

  const monthlyData = useMemo(() => {
    const arr = Array.isArray(wrapped?.monthlyTrips) ? wrapped.monthlyTrips : new Array(12).fill(0);
    return arr.length === 12 ? arr : new Array(12).fill(0);
  }, [wrapped]);
  const maxMonthly = useMemo(() => Math.max(1, ...monthlyData), [monthlyData]);

  const blobTranslateY = blobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 22],
  });
  const blobScale = blobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.12],
  });

  const slideEnterStyle = {
    opacity: contentAnim,
    transform: [
      {
        translateY: contentAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [28, 0],
        }),
      },
      {
        scale: contentAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.96, 1],
        }),
      },
    ],
  };

  // ── TRẠNG THÁI ĐANG TẢI ──
  if (loading) {
    return (
      <View style={[styles.fullScreen, { backgroundColor: '#0A0A0F' }]}>
        <StatusBar barStyle="light-content" />
        <Animated.View
          style={[
            styles.bgBlobTop,
            { backgroundColor: '#FF2E93', opacity: 0.55, transform: [{ scale: blobScale }] },
          ]}
        />
        <Animated.View
          style={[
            styles.bgBlobBottom,
            { backgroundColor: '#7B2FF7', opacity: 0.55, transform: [{ translateY: blobTranslateY }] },
          ]}
        />
        <SafeAreaView style={styles.centerContent}>
          <View style={styles.loadingBadge}>
            <Text style={styles.loadingBadgeText}>WRAPPED {year}</Text>
          </View>
          <ActivityIndicator size="large" color="#C7FF34" style={{ marginVertical: 26 }} />
          <Text style={styles.loadingTitle}>{LOADING_MESSAGES[loadingMsgIdx]}</Text>
          <Text style={styles.loadingSub}>Dữ liệu đang được tổng hợp trực tiếp từ hệ thống VinFlash</Text>
          <TouchableOpacity
            style={styles.cancelLoadBtn}
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.cancelLoadText}>Đóng</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    );
  }

  // ── TRẠNG THÁI LỖI ──
  if (error || !wrapped) {
    return (
      <View style={[styles.fullScreen, { backgroundColor: '#0A0A0F' }]}>
        <StatusBar barStyle="light-content" />
        <SafeAreaView style={styles.centerContent}>
          <Ionicons name="cloud-offline-outline" size={56} color="#FF2E93" />
          <Text style={styles.errorTitle}>Chưa mở được Wrapped {year}</Text>
          <Text style={styles.errorSub}>{error || 'Không có dữ liệu phản hồi.'}</Text>
          <View style={styles.errorBtns}>
            <TouchableOpacity style={styles.retryBtn} onPress={fetchWrapped}>
              <Ionicons name="refresh" size={18} color="#0A0A0F" />
              <Text style={styles.retryBtnText}>Thử lại</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeErrBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.closeErrBtnText}>Quay lại</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const renderSlideBody = () => {
    switch (currentIndex) {
      // SLIDE 0: INTRO
      case 0:
        return (
          <View style={styles.slideInner}>
            <View style={[styles.eyebrowPill, { backgroundColor: '#C7FF34' }]}>
              <Text style={[styles.eyebrowText, { color: '#0A0A0F' }]}>VINFLASH WRAPPED</Text>
            </View>
            <Text style={[styles.megaYear, { color: '#C7FF34' }]}>{wrapped.year}</Text>
            <Text style={[styles.headline, { color: theme.text }]}>
              Chào {wrapped.customerName || 'bạn'},{'\n'}sẵn sàng tua lại?
            </Text>
            <Text style={[styles.bodyCopy, { color: theme.muted }]}>
              {wrapped.completedTrips > 0
                ? 'Những chuyến xe chớp nhoáng, cung đường quen thuộc và dấu ấn của riêng bạn trong năm qua.'
                : 'Năm qua mới chỉ là màn khởi động — cùng xem hành trình đầu tiên của bạn với VinFlash nhé!'}
            </Text>
            <View style={styles.introChipRow}>
              <View style={styles.introChip}>
                <Ionicons name="car-sport" size={16} color="#C7FF34" />
                <Text style={styles.introChipText}>{wrapped.completedTrips} chuyến hoàn thành</Text>
              </View>
              {wrapped.firstTripDate ? (
                <View style={styles.introChip}>
                  <Ionicons name="calendar" size={16} color="#FF2E93" />
                  <Text style={styles.introChipText}>Từ {formatShortDate(wrapped.firstTripDate)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        );

      // SLIDE 1: TỔNG QUAN HÀNH TRÌNH
      case 1:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: theme.accent }]}>TỔNG QUAN {wrapped.year}</Text>
            <Text style={[styles.headlineSmall, { color: theme.text }]}>
              Bạn đã cùng VinFlash hoàn thành
            </Text>
            <AnimatedCounter
              value={wrapped.completedTrips}
              style={[styles.giantNumber, { color: theme.accent }]}
            />
            <Text style={[styles.giantUnit, { color: theme.text }]}>chuyến đi</Text>

            <View style={styles.statGrid}>
              <View style={styles.glassTile}>
                <Text style={styles.glassVal}>{wrapped.totalSeatsBooked}</Text>
                <Text style={styles.glassLabel}>Tổng số ghế</Text>
              </View>
              <View style={styles.glassTile}>
                <Text style={styles.glassVal}>{wrapped.uniqueRoutesCount}</Text>
                <Text style={styles.glassLabel}>Cung đường</Text>
              </View>
              <View style={styles.glassTile}>
                <Text style={styles.glassVal}>{wrapped.totalBookings}</Text>
                <Text style={styles.glassLabel}>Lượt đặt vé</Text>
              </View>
              <View style={styles.glassTile}>
                <Text style={styles.glassVal}>{wrapped.uniqueDriversCount}</Text>
                <Text style={styles.glassLabel}>Bác tài gặp gỡ</Text>
              </View>
            </View>
          </View>
        );

      // SLIDE 2: TUYẾN ĐƯỜNG RUỘT
      case 2:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: theme.accent }]}>TUYẾN ĐƯỜNG RUỘT</Text>
            {wrapped.topRoute ? (
              <>
                <Text style={[styles.headlineSmall, { color: theme.text }]}>
                  Cung đường "chân ái" năm nay của bạn là
                </Text>
                <View style={styles.topRouteCard}>
                  <View style={styles.routeEndpoint}>
                    <Ionicons name="radio-button-on" size={18} color="#C7FF34" />
                    <Text style={styles.routeName} numberOfLines={2}>{wrapped.topRoute.pickup}</Text>
                  </View>
                  <View style={styles.routeLineWrap}>
                    <View style={styles.routeLineDashed} />
                    <View style={styles.routeCountPill}>
                      <Text style={styles.routeCountText}>{wrapped.topRoute.tripCount} chuyến</Text>
                    </View>
                  </View>
                  <View style={styles.routeEndpoint}>
                    <Ionicons name="location" size={18} color="#FF2E93" />
                    <Text style={styles.routeName} numberOfLines={2}>{wrapped.topRoute.dropoff}</Text>
                  </View>
                </View>

                {Array.isArray(wrapped.topRoutes) && wrapped.topRoutes.length > 1 ? (
                  <View style={{ marginTop: 18, width: '100%', gap: 10 }}>
                    <Text style={[styles.subSectionLabel, { color: theme.muted }]}>TOP CUNG ĐƯỜNG</Text>
                    {wrapped.topRoutes.map((r, i) => (
                      <View key={`${r.label}-${i}`} style={styles.rankRow}>
                        <Text style={[styles.rankNum, { color: i === 0 ? '#C7FF34' : '#00E5FF' }]}>#{i + 1}</Text>
                        <Text style={styles.rankLabel} numberOfLines={1}>{r.label}</Text>
                        <Text style={styles.rankCount}>{r.tripCount}x</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : (
              <>
                <Ionicons name="map-outline" size={64} color="#C7FF34" style={{ marginBottom: 16 }} />
                <Text style={[styles.headline, { color: theme.text }]}>Chưa có tuyến ruột</Text>
                <Text style={[styles.bodyCopy, { color: theme.muted }]}>
                  Hoàn thành chuyến xe ghép đầu tiên để mở khóa bản đồ hành trình của riêng bạn nhé!
                </Text>
              </>
            )}
          </View>
        );

      // SLIDE 3: TIỀN & TÁC ĐỘNG XANH (Nền acid lime, chữ đen tương phản cao)
      case 3:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: '#0A0A0F' }]}>CHI TIÊU & SỐNG XANH</Text>
            <Text style={[styles.headlineSmall, { color: '#0A0A0F' }]}>
              Tổng chi cho các chuyến xe ghép
            </Text>
            <AnimatedCounter
              value={Number(wrapped.totalSpent || 0)}
              formatter={(v) => `${Math.round(v).toLocaleString('vi-VN')} đ`}
              style={[styles.moneyBig, { color: '#0A0A0F' }]}
            />

            <View style={styles.darkHighlightCard}>
              <Text style={styles.darkHighlightLabel}>ƯỚC TÍNH TIẾT KIỆM SO VỚI ĐI RIÊNG</Text>
              <Text style={styles.darkHighlightValue}>{formatVnd(wrapped.estimatedSaved)}</Text>
            </View>

            <View style={styles.limeBottomRow}>
              <View style={styles.limeMiniCard}>
                <Ionicons name="leaf" size={20} color="#C7FF34" />
                <Text style={styles.limeMiniVal}>{wrapped.co2SavedKg || 0} kg</Text>
                <Text style={styles.limeMiniLabel}>CO₂ ước tính giảm</Text>
              </View>
              <View style={styles.limeMiniCard}>
                <Ionicons name="wallet" size={20} color="#00E5FF" />
                <Text style={styles.limeMiniVal}>
                  {wrapped.onlineBookingsCount}/{wrapped.cashBookingsCount}
                </Text>
                <Text style={styles.limeMiniLabel}>Online / Tiền mặt</Text>
              </View>
            </View>
          </View>
        );

      // SLIDE 4: NHỊP DI CHUYỂN THEO THÁNG
      case 4:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: '#0A0A0F' }]}>NHỊP DI CHUYỂN</Text>
            <Text style={[styles.headlineSmall, { color: '#FFFFFF' }]}>
              {wrapped.busiestMonthTrips > 0
                ? `Tháng ${wrapped.busiestMonth} là tháng bạn bùng nổ nhất`
                : 'Biểu đồ 12 tháng của bạn'}
            </Text>
            {wrapped.busiestMonthTrips > 0 ? (
              <Text style={styles.bigInlineStat}>{wrapped.busiestMonthTrips} chuyến trong T{wrapped.busiestMonth}</Text>
            ) : null}

            <View style={styles.chartCard}>
              <View style={styles.barsRow}>
                {monthlyData.map((count, idx) => {
                  const pct = Math.max(8, Math.round((count / maxMonthly) * 100));
                  const isPeak = count > 0 && idx + 1 === wrapped.busiestMonth;
                  return (
                    <View key={idx} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: `${pct}%`,
                              backgroundColor: isPeak ? '#C7FF34' : count > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.22)',
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.barMonth, isPeak && { color: '#C7FF34', fontWeight: '900' }]}>
                        {idx + 1}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.timeMetaRow}>
              <View style={styles.timeMetaPill}>
                <Ionicons name="time" size={15} color="#C7FF34" />
                <Text style={styles.timeMetaText}>{wrapped.peakTimeSlotLabel || 'Sáng sớm'}</Text>
              </View>
              {wrapped.favoriteDayOfWeek ? (
                <View style={styles.timeMetaPill}>
                  <Ionicons name="calendar-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.timeMetaText}>Hay đi: {wrapped.favoriteDayOfWeek}</Text>
                </View>
              ) : null}
            </View>
          </View>
        );

      // SLIDE 5: TÀI XẾ ĐỒNG HÀNH & ĐÁNH GIÁ 5 SAO
      case 5:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: theme.accent }]}>KẾT NỐI & 5 SAO</Text>
            {wrapped.favoriteDriverName ? (
              <View style={styles.driverHeroCard}>
                {wrapped.favoriteDriverAvatar ? (
                  <Image
                    source={{ uri: resolveImageUrl(wrapped.favoriteDriverAvatar) }}
                    style={styles.driverAvatar}
                  />
                ) : (
                  <View style={styles.driverAvatarFallback}>
                    <Ionicons name="person" size={34} color="#0A0A0F" />
                  </View>
                )}
                <Text style={styles.driverRoleLabel}>BÁC TÀI ĐỒNG HÀNH NHIỀU NHẤT</Text>
                <Text style={styles.driverName}>{wrapped.favoriteDriverName}</Text>
                <Text style={styles.driverTrips}>{wrapped.favoriteDriverTripCount} chuyến cùng nhau</Text>
              </View>
            ) : (
              <View style={styles.driverHeroCard}>
                <View style={styles.driverAvatarFallback}>
                  <Ionicons name="star" size={34} color="#0A0A0F" />
                </View>
                <Text style={styles.driverRoleLabel}>CỘNG ĐỒNG VINFLASH</Text>
                <Text style={styles.driverName}>
                  {wrapped.uniqueDriversCount > 0
                    ? `${wrapped.uniqueDriversCount} bác tài tuyệt vời`
                    : 'Chờ bác tài đầu tiên'}
                </Text>
              </View>
            )}

            <View style={styles.reviewRow}>
              <View style={styles.reviewTile}>
                <Text style={[styles.reviewVal, { color: '#C7FF34' }]}>{wrapped.reviewsGivenCount}</Text>
                <Text style={styles.reviewLbl}>Lượt đánh giá</Text>
              </View>
              <View style={styles.reviewTile}>
                <Text style={[styles.reviewVal, { color: '#FF2E93' }]}>{wrapped.fiveStarCount}</Text>
                <Text style={styles.reviewLbl}>Đánh giá 5★</Text>
              </View>
              <View style={styles.reviewTile}>
                <Text style={[styles.reviewVal, { color: '#00E5FF' }]}>
                  {wrapped.averageRatingGiven > 0 ? wrapped.averageRatingGiven.toFixed(1) : '--'}
                </Text>
                <Text style={styles.reviewLbl}>Điểm TB bạn chấm</Text>
              </View>
            </View>
          </View>
        );

      // SLIDE 6: DANH HIỆU 2026
      case 6:
        return (
          <View style={styles.slideInner}>
            <Text style={[styles.slideKicker, { color: '#C7FF34' }]}>DANH HIỆU {wrapped.year}</Text>
            <View style={styles.badgeCircle}>
              <Text style={styles.badgeEmoji}>{wrapped.badgeEmoji || '⚡'}</Text>
            </View>
            <Text style={styles.badgeTitle}>{wrapped.badgeTitle}</Text>
            <Text style={styles.badgeSub}>{wrapped.badgeSubtitle}</Text>
            <View style={styles.messageBox}>
              <Text style={styles.messageText}>{wrapped.personalMessage}</Text>
            </View>
          </View>
        );

      // SLIDE 7: POSTER CHIA SẺ
      case 7:
      default:
        return (
          <View style={styles.slideInner}>
            <View ref={posterRef} collapsable={false} style={styles.posterCaptureFrame}>
              <View style={styles.posterCard}>
                <View style={styles.posterTopBar}>
                  <Text style={styles.posterBrand}>VINFLASH</Text>
                  <View style={styles.posterYearPill}>
                    <Text style={styles.posterYearText}>WRAPPED {wrapped.year}</Text>
                  </View>
                </View>

                <Text style={styles.posterName}>{wrapped.customerName || 'Hành khách VinFlash'}</Text>
                <View style={styles.posterBadgeRow}>
                  <Text style={styles.posterEmoji}>{wrapped.badgeEmoji || '⚡'}</Text>
                  <Text style={styles.posterBadgeText}>{wrapped.badgeTitle}</Text>
                </View>

                <View style={styles.posterStatsGrid}>
                  <View style={styles.posterStatBox}>
                    <Text style={[styles.posterStatVal, { color: '#C7FF34' }]}>{wrapped.completedTrips}</Text>
                    <Text style={styles.posterStatLbl}>Chuyến hoàn thành</Text>
                  </View>
                  <View style={styles.posterStatBox}>
                    <Text style={[styles.posterStatVal, { color: '#FF2E93' }]}>{wrapped.totalSeatsBooked}</Text>
                    <Text style={styles.posterStatLbl}>Ghế đã đi</Text>
                  </View>
                  <View style={styles.posterStatBox}>
                    <Text style={[styles.posterStatVal, { color: '#00E5FF' }]}>
                      {wrapped.co2SavedKg} kg
                    </Text>
                    <Text style={styles.posterStatLbl}>CO₂ giảm ước tính</Text>
                  </View>
                  <View style={styles.posterStatBox}>
                    <Text style={[styles.posterStatVal, { color: '#FFFFFF' }]}>
                      {wrapped.fiveStarCount}★
                    </Text>
                    <Text style={styles.posterStatLbl}>Lượt đánh giá 5 sao</Text>
                  </View>
                </View>

                {wrapped.topRoute?.label ? (
                  <View style={styles.posterRouteFooter}>
                    <Text style={styles.posterRouteLbl}>TUYẾN ĐƯỜNG RUỘT</Text>
                    <Text style={styles.posterRouteVal} numberOfLines={1}>
                      {wrapped.topRoute.label} ({wrapped.topRoute.tripCount}x)
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.posterMoneyLine}>
                  Ước tính tiết kiệm {formatVnd(wrapped.estimatedSaved)} nhờ đi xe ghép
                </Text>
              </View>
            </View>

            <View style={styles.shareActions}>
              <TouchableOpacity
                style={[styles.shareBtn, sharing && { opacity: 0.7 }]}
                onPress={handleShare}
                disabled={sharing}
                activeOpacity={0.85}
              >
                {sharing ? (
                  <ActivityIndicator size="small" color="#0A0A0F" />
                ) : (
                  <Ionicons name="image-outline" size={18} color="#0A0A0F" />
                )}
                <Text style={styles.shareBtnText}>
                  {sharing ? 'Đang tạo ảnh...' : 'Chia sẻ ảnh Wrapped'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.replayBtn}
                onPress={() => {
                  progressValueRef.current = 0;
                  remainingRef.current = SLIDE_DURATION_MS;
                  setCurrentIndex(0);
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        );
    }
  };

  return (
    <View style={[styles.fullScreen, { backgroundColor: theme.bg }]}>
      <StatusBar barStyle={isLightSlide ? 'dark-content' : 'light-content'} />

      {/* Nền neon hình học kiểu Spotify Wrapped */}
      <Animated.View
        style={[
          styles.bgBlobTop,
          { backgroundColor: theme.blob1, transform: [{ scale: blobScale }] },
        ]}
      />
      <Animated.View
        style={[
          styles.bgBlobBottom,
          { backgroundColor: theme.blob2, transform: [{ translateY: blobTranslateY }] },
        ]}
      />

      {/* Tap zones để chuyển slide trái/phải & giữ để tạm dừng */}
      <View style={styles.tapLayer}>
        <Pressable
          style={styles.tapLeft}
          onPress={goPrev}
          onLongPress={() => setPaused(true)}
          onPressOut={() => setPaused(false)}
          delayLongPress={180}
        />
        <Pressable
          style={styles.tapRight}
          onPress={goNext}
          onLongPress={() => setPaused(true)}
          onPressOut={() => setPaused(false)}
          delayLongPress={180}
        />
      </View>

      <SafeAreaView style={styles.overlaySafe} pointerEvents="box-none">
        {/* Top segmented progress bar */}
        <View style={styles.progressRow}>
          {SLIDE_THEMES.map((_, idx) => {
            const trackColor = isLightSlide ? 'rgba(10,10,15,0.2)' : 'rgba(255,255,255,0.28)';
            const fillColor = isLightSlide ? '#0A0A0F' : '#FFFFFF';
            return (
              <View key={idx} style={[styles.progressTrack, { backgroundColor: trackColor }]}>
                {idx < currentIndex ? (
                  <View style={[styles.progressFillStatic, { width: '100%', backgroundColor: fillColor }]} />
                ) : idx === currentIndex ? (
                  <Animated.View
                    style={[
                      styles.progressFillStatic,
                      {
                        backgroundColor: fillColor,
                        width: progressAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0%', '100%'],
                        }),
                      },
                    ]}
                  />
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Top header controls */}
        <View style={styles.headerRow}>
          <View style={styles.brandMiniWrap}>
            <View style={[styles.brandDot, { backgroundColor: isLightSlide ? '#0A0A0F' : '#C7FF34' }]} />
            <Text style={[styles.brandMiniText, { color: theme.text }]}>
              VINFLASH • {wrapped.year}
            </Text>
          </View>
          <View style={styles.headerActions}>
            {currentIndex < totalSlides - 1 ? (
              <TouchableOpacity
                style={[styles.iconCircle, isLightSlide && styles.iconCircleDark]}
                onPress={() => setPaused((p) => !p)}
              >
                <Ionicons
                  name={paused ? 'play' : 'pause'}
                  size={18}
                  color={isLightSlide ? '#0A0A0F' : '#FFFFFF'}
                />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[styles.iconCircle, isLightSlide && styles.iconCircleDark]}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="close" size={20} color={isLightSlide ? '#0A0A0F' : '#FFFFFF'} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Main animated slide content */}
        <Animated.View
          style={[styles.contentContainer, slideEnterStyle]}
          pointerEvents={currentIndex === totalSlides - 1 ? 'box-none' : 'none'}
        >
          {renderSlideBody()}
        </Animated.View>

        {/* Bottom navigation controls */}
        <View style={styles.bottomHintRow} pointerEvents="box-none">
          {currentIndex > 0 ? (
            <TouchableOpacity
              style={[
                styles.bottomBackBtn,
                {
                  backgroundColor: isLightSlide ? 'rgba(10,10,15,0.12)' : 'rgba(255,255,255,0.16)',
                },
              ]}
              onPress={goPrev}
              activeOpacity={0.75}
            >
              <Ionicons name="chevron-back" size={18} color={isLightSlide ? '#0A0A0F' : '#FFFFFF'} />
            </TouchableOpacity>
          ) : null}

          {currentIndex < totalSlides - 1 ? (
            <TouchableOpacity
              style={[
                styles.bottomNextBtn,
                { backgroundColor: isLightSlide ? '#0A0A0F' : '#C7FF34' },
              ]}
              onPress={goNext}
              activeOpacity={0.82}
            >
              <Text
                style={[
                  styles.bottomNextText,
                  { color: isLightSlide ? '#C7FF34' : '#0A0A0F' },
                ]}
              >
                Chạm để tiếp tục • {currentIndex + 1}/{totalSlides}
              </Text>
              <Ionicons
                name="chevron-forward"
                size={16}
                color={isLightSlide ? '#C7FF34' : '#0A0A0F'}
              />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[
                styles.bottomNextBtn,
                { backgroundColor: 'rgba(255,255,255,0.16)' },
              ]}
              onPress={goPrev}
              activeOpacity={0.82}
            >
              <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
              <Text style={[styles.bottomNextText, { color: '#FFFFFF' }]}>
                Xem lại trang trước • {totalSlides}/{totalSlides}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    overflow: 'hidden',
  },
  bgBlobTop: {
    position: 'absolute',
    top: -90,
    right: -70,
    width: SCREEN_WIDTH * 0.85,
    height: SCREEN_WIDTH * 0.85,
    borderRadius: SCREEN_WIDTH * 0.425,
    opacity: 0.45,
  },
  bgBlobBottom: {
    position: 'absolute',
    bottom: -110,
    left: -80,
    width: SCREEN_WIDTH * 0.9,
    height: SCREEN_WIDTH * 0.9,
    borderRadius: SCREEN_WIDTH * 0.45,
    opacity: 0.42,
  },
  tapLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    zIndex: 1,
  },
  tapLeft: {
    flex: 0.35,
  },
  tapRight: {
    flex: 0.65,
  },
  overlaySafe: {
    flex: 1,
    zIndex: 2,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 16) + 6 : 8,
    paddingHorizontal: 16,
  },
  progressRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 12,
  },
  progressTrack: {
    flex: 1,
    height: 3.5,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFillStatic: {
    height: '100%',
    borderRadius: 99,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  brandMiniWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  brandMiniText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleDark: {
    backgroundColor: 'rgba(10,10,15,0.12)',
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  slideInner: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  eyebrowPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginBottom: 10,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  megaYear: {
    fontSize: 78,
    fontWeight: '900',
    letterSpacing: -3,
    lineHeight: 84,
    marginBottom: 8,
  },
  slideKicker: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 10,
  },
  headline: {
    fontSize: 32,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.8,
    lineHeight: 38,
    marginBottom: 12,
  },
  headlineSmall: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 29,
    marginBottom: 8,
  },
  bodyCopy: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 320,
  },
  introChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 26,
  },
  introChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  introChipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  giantNumber: {
    fontSize: 88,
    fontWeight: '900',
    letterSpacing: -3,
    lineHeight: 92,
  },
  giantUnit: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 24,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  glassTile: {
    width: '47%',
    backgroundColor: 'rgba(10,10,15,0.34)',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  glassVal: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  glassLabel: {
    marginTop: 2,
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.82)',
  },
  topRouteCard: {
    width: '100%',
    backgroundColor: '#0A0A0F',
    borderRadius: 24,
    padding: 20,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: '#C7FF34',
  },
  routeEndpoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  routeName: {
    flex: 1,
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  routeLineWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
    paddingLeft: 8,
    gap: 12,
  },
  routeLineDashed: {
    width: 2,
    height: 30,
    backgroundColor: 'rgba(199,255,52,0.65)',
  },
  routeCountPill: {
    backgroundColor: '#C7FF34',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  routeCountText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0A0A0F',
  },
  subSectionLabel: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 2,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(10,10,15,0.34)',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 14,
    gap: 10,
  },
  rankNum: {
    fontSize: 14,
    fontWeight: '900',
    width: 26,
  },
  rankLabel: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  rankCount: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  moneyBig: {
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
    marginVertical: 8,
    textAlign: 'center',
  },
  darkHighlightCard: {
    width: '100%',
    backgroundColor: '#0A0A0F',
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 18,
    alignItems: 'center',
    marginTop: 14,
  },
  darkHighlightLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#C7FF34',
    letterSpacing: 1.1,
    marginBottom: 6,
  },
  darkHighlightValue: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  limeBottomRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 12,
  },
  limeMiniCard: {
    flex: 1,
    backgroundColor: '#0A0A0F',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 4,
  },
  limeMiniVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  limeMiniLabel: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.72)',
    fontWeight: '600',
    textAlign: 'center',
  },
  bigInlineStat: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0A0A0F',
    backgroundColor: '#C7FF34',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 6,
    marginBottom: 14,
  },
  chartCard: {
    width: '100%',
    backgroundColor: 'rgba(10,10,15,0.34)',
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 12,
    marginTop: 6,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: Math.min(200, SCREEN_HEIGHT * 0.23),
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: '62%',
    justifyContent: 'flex-end',
    marginBottom: 6,
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
    minHeight: 6,
  },
  barMonth: {
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
  },
  timeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
  },
  timeMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(10,10,15,0.42)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  timeMetaText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  driverHeroCard: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 24,
    paddingVertical: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,229,255,0.35)',
    marginBottom: 16,
  },
  driverAvatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    borderColor: '#00E5FF',
    marginBottom: 12,
  },
  driverAvatarFallback: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#00E5FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  driverRoleLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#00E5FF',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  driverName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  driverTrips: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '700',
    color: '#C7FF34',
  },
  reviewRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  reviewTile: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  reviewVal: {
    fontSize: 24,
    fontWeight: '900',
  },
  reviewLbl: {
    marginTop: 4,
    fontSize: 11,
    color: 'rgba(255,255,255,0.75)',
    fontWeight: '600',
    textAlign: 'center',
  },
  badgeCircle: {
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: 'rgba(199,255,52,0.16)',
    borderWidth: 3,
    borderColor: '#C7FF34',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  badgeEmoji: {
    fontSize: 54,
  },
  badgeTitle: {
    fontSize: 30,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  badgeSub: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '600',
    color: '#C7FF34',
    textAlign: 'center',
    maxWidth: 310,
  },
  messageBox: {
    marginTop: 22,
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    padding: 18,
    borderLeftWidth: 4,
    borderLeftColor: '#FF2E93',
  },
  messageText: {
    fontSize: 14.5,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '500',
  },
  posterCaptureFrame: {
    width: '100%',
    backgroundColor: '#0A0A0F',
    borderRadius: 28,
    padding: 6,
  },
  posterCard: {
    width: '100%',
    backgroundColor: '#12121A',
    borderRadius: 26,
    padding: 20,
    borderWidth: 2,
    borderColor: '#C7FF34',
  },
  posterTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  posterBrand: {
    fontSize: 15,
    fontWeight: '900',
    color: '#C7FF34',
    letterSpacing: 1.8,
  },
  posterYearPill: {
    backgroundColor: '#FF2E93',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  posterYearText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  posterName: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  posterBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    marginBottom: 16,
  },
  posterEmoji: {
    fontSize: 18,
  },
  posterBadgeText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#C7FF34',
  },
  posterStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  posterStatBox: {
    width: '48%',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  posterStatVal: {
    fontSize: 24,
    fontWeight: '900',
  },
  posterStatLbl: {
    marginTop: 2,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.72)',
    fontWeight: '600',
  },
  posterRouteFooter: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  posterRouteLbl: {
    fontSize: 10,
    fontWeight: '900',
    color: '#00E5FF',
    letterSpacing: 1.2,
  },
  posterRouteVal: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  posterMoneyLine: {
    marginTop: 10,
    fontSize: 12,
    color: 'rgba(255,255,255,0.68)',
    fontWeight: '600',
  },
  shareActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 18,
    width: '100%',
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#C7FF34',
    paddingVertical: 14,
    borderRadius: 999,
  },
  shareBtnText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0A0A0F',
  },
  replayBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  bottomBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
  },
  bottomNextText: {
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  bottomHintText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  loadingBadge: {
    backgroundColor: '#C7FF34',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  loadingBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0A0A0F',
    letterSpacing: 1.5,
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  loadingSub: {
    marginTop: 8,
    fontSize: 13,
    color: 'rgba(255,255,255,0.68)',
    textAlign: 'center',
  },
  cancelLoadBtn: {
    marginTop: 28,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  cancelLoadText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  errorTitle: {
    marginTop: 16,
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  errorSub: {
    marginTop: 8,
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    lineHeight: 20,
  },
  errorBtns: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#C7FF34',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0A0A0F',
  },
  closeErrBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  closeErrBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
