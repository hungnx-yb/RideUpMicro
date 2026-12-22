import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * Banner mở VinFlash Wrapped 2026 (Spotify Wrapped style).
 * LƯU Ý: Banner hoàn toàn KHÔNG gọi API khi mount.
 * Chỉ khi người dùng bấm vào mới điều hướng sang màn VinFlashWrapped để tải dữ liệu.
 */
export default function WrappedBanner({ year = 2026, onPress }) {
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    floatLoop.start();
    return () => {
      pulseLoop.stop();
      floatLoop.stop();
    };
  }, [pulseAnim, floatAnim]);

  const orbScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.16],
  });

  const floatY = floatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={styles.wrapper}
    >
      <View style={styles.card}>
        {/* Abstract Spotify-Wrapped neon blobs */}
        <Animated.View
          style={[
            styles.blobPink,
            { transform: [{ scale: orbScale }] },
          ]}
        />
        <Animated.View
          style={[
            styles.blobPurple,
            { transform: [{ translateY: floatY }] },
          ]}
        />
        <View style={styles.blobLime} />
        <View style={styles.stripeBar} />

        {/* Content */}
        <View style={styles.contentRow}>
          <View style={styles.textCol}>
            <View style={styles.tagPill}>
              <Ionicons name="sparkles" size={11} color="#0A0A0F" />
              <Text style={styles.tagText}>MỚI • {year}</Text>
            </View>

            <Text style={styles.titleLine}>
              VinFlash{' '}
              <Text style={styles.titleAccent}>Wrapped</Text>
            </Text>
            <Text style={styles.subtitle}>
              Nhìn lại những chuyến xe chớp nhoáng & danh hiệu {year} của bạn
            </Text>

            <View style={styles.ctaRow}>
              <View style={styles.ctaBtn}>
                <Text style={styles.ctaText}>Mở ngay</Text>
                <Ionicons name="arrow-forward" size={14} color="#0A0A0F" />
              </View>
            </View>
          </View>

          <Animated.View
            style={[
              styles.yearBadgeWrap,
              { transform: [{ translateY: floatY }, { rotate: '-7deg' }] },
            ]}
          >
            <View style={styles.yearBadge}>
              <Text style={styles.yearMini}>MY</Text>
              <Text style={styles.yearBig}>{String(year).slice(-2)}</Text>
            </View>
          </Animated.View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginBottom: 18,
  },
  card: {
    borderRadius: 22,
    backgroundColor: '#0A0A0F',
    overflow: 'hidden',
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(199, 255, 52, 0.35)',
    shadowColor: '#7B2FF7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
    elevation: 7,
  },
  blobPink: {
    position: 'absolute',
    right: -28,
    top: -36,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#FF2E93',
    opacity: 0.78,
  },
  blobPurple: {
    position: 'absolute',
    left: -35,
    bottom: -45,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: '#7B2FF7',
    opacity: 0.65,
  },
  blobLime: {
    position: 'absolute',
    right: 78,
    bottom: -24,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#C7FF34',
    opacity: 0.85,
  },
  stripeBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#C7FF34',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  textCol: {
    flex: 1,
  },
  tagPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#C7FF34',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 8,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#0A0A0F',
    letterSpacing: 0.8,
  },
  titleLine: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  titleAccent: {
    color: '#C7FF34',
  },
  subtitle: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.86)',
    fontWeight: '500',
  },
  ctaRow: {
    marginTop: 12,
    flexDirection: 'row',
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ctaText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A0A0F',
  },
  yearBadgeWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearBadge: {
    width: 72,
    height: 72,
    borderRadius: 18,
    backgroundColor: '#0A0A0F',
    borderWidth: 2.5,
    borderColor: '#C7FF34',
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearMini: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FF2E93',
    letterSpacing: 2,
  },
  yearBig: {
    fontSize: 30,
    fontWeight: '900',
    color: '#C7FF34',
    lineHeight: 32,
  },
});
