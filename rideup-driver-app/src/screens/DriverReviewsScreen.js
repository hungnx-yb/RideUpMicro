import React, { useCallback, useEffect, useState } from 'react';
import NoelInnerBackground from '../components/NoelInnerBackground';
import { isNoelTheme, THEME_COLORS, registerThemeRefresh } from '../config/seasonalTheme';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiService } from '../services/apiService';
import DriverRatingCard from '../components/DriverRatingCard';

/**
 * Màn "Đánh giá của tôi": thống kê sao và các đánh giá khách để lại cho tài xế
 * (tách riêng khỏi màn Ví).
 */
export default function DriverReviewsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [averageRating, setAverageRating] = useState(null);
  const [reviews, setReviews] = useState([]);

  const fetchData = useCallback(async () => {
    try {
      const [repRes, eligibilityRes] = await Promise.all([
        apiService.getDriverReputation().catch(() => null),
        apiService.getMyEligibility().catch(() => null),
      ]);
      setAverageRating(repRes?.data?.result?.driverRating ?? null);

      const driverId = eligibilityRes?.data?.result?.driverId;
      if (driverId) {
        const reviewsRes = await apiService.getDriverReviews(driverId).catch(() => null);
        const raw = reviewsRes?.data?.result;
        setReviews(Array.isArray(raw) ? raw : (raw?.content || raw?.reviews || []));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <SafeAreaView style={styles.container}>
      <NoelInnerBackground />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Đánh giá của tôi</Text>
        <View style={styles.headerBtn} />
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={THEME_COLORS.primary} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchData(); }} />}
        >
          <DriverRatingCard averageRating={averageRating} reviews={reviews} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const buildStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME_COLORS.background },
  header: isNoelTheme
    ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'transparent' }
    : { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#0F172A' },
  content: { padding: 16, paddingBottom: 40 },
});
let styles = buildStyles();
registerThemeRefresh(() => {
  styles = buildStyles();
});
