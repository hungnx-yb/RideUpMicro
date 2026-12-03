import React, { useEffect, useRef, useMemo } from 'react';
import { View, Animated, Easing, StyleSheet } from 'react-native';

const SWEEP_DURATION = 1600; // ms / vòng
const TRAIL_STEPS = 14;      // số tia tạo vệt gradient
const TRAIL_SPREAD = 4;      // độ giữa các tia → vệt ~56°

// Mục tiêu: góc (độ, 0 = 12h, theo chiều kim đồng hồ) và khoảng cách tới tâm (0..1)
const TARGETS = [
  { angle: 52, dist: 0.62 },
  { angle: 168, dist: 0.38 },
  { angle: 281, dist: 0.74 },
];

/**
 * Icon rada minimalist: vòng đồng tâm, tia quét xoay 360° liên tục theo chiều kim đồng hồ,
 * vệt gradient mờ dần, chấm mục tiêu sáng lên khi tia quét đi qua.
 * Đọc rõ ở 24–32px, đẹp hơn ở 40px+.
 */
export default function RadarScanner({ size = 32, color = '#22D3EE', background = '#0B1220' }) {
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: SWEEP_DURATION,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const half = size / 2;
  const stroke = Math.max(1, size / 32);
  const rotate = sweep.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const trail = useMemo(
    () =>
      Array.from({ length: TRAIL_STEPS }, (_, i) => ({
        angle: i * TRAIL_SPREAD,
        width: i === 0 ? stroke * 1.4 : Math.max(1.5, size / 14),
        opacity: i === 0 ? 1 : 0.35 * Math.pow(1 - i / TRAIL_STEPS, 1.6),
      })),
    [size, stroke]
  );

  // Mỗi chấm sáng bừng khi tia quét tới góc của nó rồi mờ dần trong ~1/3 vòng
  const blips = useMemo(
    () =>
      TARGETS.map((t) => {
        const p = t.angle / 360;
        const fade = 0.33;
        const LOW = 0.15;
        let inputRange;
        let outputRange;
        if (p + fade <= 1) {
          inputRange = [0, p, p + fade, 1];
          outputRange = [LOW, 1, LOW, LOW];
        } else {
          // Vệt mờ tràn qua mốc 0° → tách đoạn: phần dư ở đầu vòng, phần sáng ở cuối vòng
          const over = p + fade - 1;           // phần tràn sang vòng sau
          const atEnd = 1 - (1 - LOW) * ((1 - p) / fade); // độ sáng tại cuối vòng
          inputRange = [0, over, p, 1];
          outputRange = [atEnd, LOW, 1, atEnd];
        }
        const rad = (t.angle * Math.PI) / 180;
        return {
          left: half + Math.sin(rad) * t.dist * half,
          top: half - Math.cos(rad) * t.dist * half,
          opacity: sweep.interpolate({ inputRange, outputRange, extrapolate: 'clamp' }),
        };
      }),
    [sweep, half]
  );

  const dot = Math.max(2.5, size / 11);

  return (
    <View style={[styles.wrap, { width: size, height: size, borderRadius: half, backgroundColor: background }]}>
      {/* Vòng đồng tâm */}
      {[1, 0.66, 0.33].map((r) => (
        <View
          key={r}
          style={[
            styles.ring,
            {
              width: size * r,
              height: size * r,
              borderRadius: (size * r) / 2,
              left: half - (size * r) / 2,
              top: half - (size * r) / 2,
              borderWidth: stroke,
              borderColor: color,
              opacity: r === 1 ? 0.7 : 0.3,
            },
          ]}
        />
      ))}

      {/* Trục chữ thập mờ */}
      <View style={{ position: 'absolute', left: half - stroke / 2, top: 0, width: stroke, height: size, backgroundColor: color, opacity: 0.15 }} />
      <View style={{ position: 'absolute', top: half - stroke / 2, left: 0, height: stroke, width: size, backgroundColor: color, opacity: 0.15 }} />

      {/* Tia quét + vệt gradient (vệt nằm phía sau, ngược chiều quay) */}
      <Animated.View style={[styles.layer, { width: size, height: size, transform: [{ rotate }] }]}>
        {trail.map((t, i) => (
          <View key={i} style={[styles.layer, { width: size, height: size, transform: [{ rotate: `${-t.angle}deg` }] }]}>
            <View
              style={{
                position: 'absolute',
                left: half - t.width / 2,
                top: 0,
                width: t.width,
                height: half,
                backgroundColor: color,
                opacity: t.opacity,
              }}
            />
          </View>
        ))}
      </Animated.View>

      {/* Mục tiêu phát hiện */}
      {blips.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: b.left - dot / 2,
            top: b.top - dot / 2,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: color,
            opacity: b.opacity,
            shadowColor: color,
            shadowOpacity: 0.9,
            shadowRadius: dot,
            shadowOffset: { width: 0, height: 0 },
          }}
        />
      ))}

      {/* Tâm */}
      <View
        style={{
          position: 'absolute',
          left: half - dot / 2,
          top: half - dot / 2,
          width: dot,
          height: dot,
          borderRadius: dot / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  ring: { position: 'absolute' },
  layer: { position: 'absolute', top: 0, left: 0 },
});
