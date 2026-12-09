import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Modal, StyleSheet, View } from 'react-native';

const LOGO_WIDTH = 240;
const LOGO_HEIGHT = 120;
const ENTER_MS = 780;
const SWEEP_MS = 1365;
export const LOGO_ANIMATION_MS = ENTER_MS + SWEEP_MS;

/**
 * Màn chờ toàn màn hình với logo VINFLASH.
 * Chạy đúng MỘT lượt (không lặp): logo trượt vào từ trái, rồi vệt sáng lướt qua logo từ trái sang phải.
 * Tổng thời gian ~ LOGO_ANIMATION_MS, màn gọi dùng hằng số này để chờ đủ một lượt.
 * Hiển thị bằng Modal phủ toàn màn hình (kể cả thanh trạng thái, thanh tab) để logo luôn nằm giữa màn hình.
 */
export default function LogoLoadingOverlay({ visible }) {
  const enter = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return undefined;
    enter.setValue(0);
    sweep.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(enter, { toValue: 1, duration: ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [visible, enter, sweep]);

  if (!visible) return null;

  const logoTranslate = enter.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] });
  const shineTranslate = sweep.interpolate({ inputRange: [0, 1], outputRange: [-LOGO_WIDTH, LOGO_WIDTH] });

  return (
    <Modal visible transparent={false} animationType="none" statusBarTranslucent onRequestClose={() => {}}>
    <View style={styles.overlay}>
      <Animated.View style={[styles.logoBox, { opacity: enter, transform: [{ translateX: logoTranslate }] }]}>
        <Image
          source={require('../../assets/images/vinflash-logo.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="VINFLASH"
        />
        {/* Vệt sáng lướt từ trái qua phải trên logo */}
        <Animated.View style={[styles.shine, { transform: [{ translateX: shineTranslate }, { skewX: '-20deg' }] }]} />
      </Animated.View>

    </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBox: { width: LOGO_WIDTH, height: LOGO_HEIGHT, overflow: 'hidden' },
  logo: { width: LOGO_WIDTH, height: LOGO_HEIGHT },
  shine: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    width: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
});
