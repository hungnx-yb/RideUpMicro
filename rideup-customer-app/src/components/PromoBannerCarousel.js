import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Kích thước thẻ banner ở giữa (2 thẻ kế bên ló nhẹ ra 2 mép trái/phải)
const ITEM_WIDTH = Math.round(SCREEN_WIDTH * 0.78);
const ITEM_GAP = 12;
const SNAP_INTERVAL = ITEM_WIDTH + ITEM_GAP;
const SIDE_PADDING = Math.round((SCREEN_WIDTH - ITEM_WIDTH) / 2);
const BANNER_HEIGHT = 152;
const AUTO_SCROLL_MS = 3900;

/**
 * Danh sách 5 banner trang chủ khách hàng.
 * Tạm thời để image: null — chỉ cần thay bằng:
 *   require('../../assets/images/banner-1.jpg')
 * hoặc { uri: 'https://...' }
 */
export const PROMO_BANNERS = [
  { id: 'banner-4', image: require('../../assets/images/banners/banner-4.png'), placeholderTitle: 'Banner 4' },
  { id: 'banner-5', image: require('../../assets/images/banners/banner-5.png'), placeholderTitle: 'Banner 5' },
  { id: 'banner-2', image: require('../../assets/images/banners/banner-2.png'), placeholderTitle: 'Banner 2' },
  { id: 'banner-3', image: require('../../assets/images/banners/banner-3.png'), placeholderTitle: 'Banner 3' },
  { id: 'banner-1', image: require('../../assets/images/banners/banner-1.png'), placeholderTitle: 'Banner 1' },
];

export default function PromoBannerCarousel({ banners = PROMO_BANNERS }) {
  const { themeColors } = useTheme();
  const scrollX = useRef(new Animated.Value(0)).current;
  const listRef = useRef(null);
  const activeIndexRef = useRef(0);
  const isDraggingRef = useRef(false);
  const timerRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const count = banners.length;

  const stopAutoScroll = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startAutoScroll = useCallback(() => {
    stopAutoScroll();
    if (count <= 1) return;
    timerRef.current = setInterval(() => {
      if (isDraggingRef.current) return;
      const next = (activeIndexRef.current + 1) % count;
      activeIndexRef.current = next;
      setActiveIndex(next);
      listRef.current?.scrollToOffset({
        offset: next * SNAP_INTERVAL,
        animated: true,
      });
    }, AUTO_SCROLL_MS);
  }, [count, stopAutoScroll]);

  useEffect(() => {
    startAutoScroll();
    return () => stopAutoScroll();
  }, [startAutoScroll, stopAutoScroll]);

  const handleScrollBeginDrag = () => {
    isDraggingRef.current = true;
    stopAutoScroll();
  };

  const handleMomentumScrollEnd = (event) => {
    isDraggingRef.current = false;
    const offsetX = event.nativeEvent.contentOffset.x;
    const nextIdx = Math.max(0, Math.min(count - 1, Math.round(offsetX / SNAP_INTERVAL)));
    activeIndexRef.current = nextIdx;
    setActiveIndex(nextIdx);
    startAutoScroll();
  };

  const handleScrollEndDrag = (event) => {
    // Dự phòng trường hợp người dùng kéo nhẹ không kích hoạt momentum end
    const offsetX = event.nativeEvent.contentOffset.x;
    const nextIdx = Math.max(0, Math.min(count - 1, Math.round(offsetX / SNAP_INTERVAL)));
    activeIndexRef.current = nextIdx;
    setActiveIndex(nextIdx);
    isDraggingRef.current = false;
    startAutoScroll();
  };

  const renderItem = ({ item, index }) => {
    const inputRange = [
      (index - 1) * SNAP_INTERVAL,
      index * SNAP_INTERVAL,
      (index + 1) * SNAP_INTERVAL,
    ];

    const scale = scrollX.interpolate({
      inputRange,
      outputRange: [0.91, 1, 0.91],
      extrapolate: 'clamp',
    });

    const opacity = scrollX.interpolate({
      inputRange,
      outputRange: [0.68, 1, 0.68],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View
        style={[
          styles.cardOuter,
          {
            width: ITEM_WIDTH,
            marginRight: index === count - 1 ? 0 : ITEM_GAP,
            transform: [{ scale }],
            opacity,
          },
        ]}
      >
        <View style={styles.card}>
          {item.image ? (
            <Image source={item.image} style={styles.bannerImage} resizeMode="cover" />
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="image-outline" size={28} color="#94A3B8" />
              <Text style={styles.placeholderText}>{item.placeholderTitle}</Text>
            </View>
          )}
        </View>
      </Animated.View>
    );
  };

  if (!count) return null;

  return (
    <View style={styles.container}>
      <Animated.FlatList
        ref={listRef}
        data={banners}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        decelerationRate="fast"
        snapToInterval={SNAP_INTERVAL}
        snapToAlignment="start"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: SIDE_PADDING }}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: SNAP_INTERVAL,
          offset: SNAP_INTERVAL * index,
          index,
        })}
      />

      {/* Dấu chấm chỉ vị trí banner */}
      <View style={styles.dotsRow}>
        {banners.map((b, idx) => {
          const active = idx === activeIndex;
          return (
            <View
              key={b.id}
              style={[
                styles.dot,
                active && {
                  width: 18,
                  backgroundColor: themeColors.primary,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 4,
    marginBottom: 22,
  },
  cardOuter: {
    height: BANNER_HEIGHT,
  },
  card: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(241, 245, 249, 0.92)',
    gap: 6,
  },
  placeholderText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
});
