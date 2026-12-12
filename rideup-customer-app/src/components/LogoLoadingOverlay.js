import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Modal, StyleSheet, View, useWindowDimensions } from 'react-native';

const LOGO_WIDTH = 240;
const LOGO_HEIGHT = 120;
const ENTER_MS = 780;
const SWEEP_MS = 1365;
export const LOGO_ANIMATION_MS = ENTER_MS + SWEEP_MS;

/**
 * Màn chờ toàn màn hình với logo VINFLASH, chạy đúng MỘT lượt (không lặp):
 *  1. Vào màn: nếu có fromRect (vị trí logo trên màn gọi, đo bằng measureInWindow) thì logo dịch chuyển
 *     từ đúng chỗ đó xuống giữa màn hình (nền trắng che hết màn phía sau ngay từ đầu);
 *     không có fromRect thì logo trượt vào từ trái.
 *  2. Vệt sáng lướt qua logo từ trái sang phải.
 * Tổng thời gian ~ LOGO_ANIMATION_MS, màn gọi dùng hằng số này để chờ đủ một lượt.
 * Hiển thị bằng Modal phủ toàn màn hình (kể cả thanh trạng thái, thanh tab) để logo luôn nằm giữa màn hình.
 */
export default function LogoLoadingOverlay({ visible, fromRect }) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const enter = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return undefined;
    enter.setValue(0);
    sweep.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(enter, { toValue: 1, duration: ENTER_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(sweep, { toValue: 1, duration: SWEEP_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [visible, enter, sweep]);

  if (!visible) return null;

  // Logo nằm giữa màn hình; transform đưa nó về vị trí bắt đầu rồi chạy dần về 0
  let logoStyle;
  if (fromRect && fromRect.width > 0) {
    const offsetX = fromRect.x + fromRect.width / 2 - screenWidth / 2;
    const offsetY = fromRect.y + fromRect.height / 2 - screenHeight / 2;
    const startScale = fromRect.width / LOGO_WIDTH;
    logoStyle = {
      transform: [
        { translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [offsetX, 0] }) },
        { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [offsetY, 0] }) },
        { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [startScale, 1] }) },
      ],
    };
  } else {
    logoStyle = {
      opacity: enter,
      transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }],
    };
  }
  const shineTranslate = sweep.interpolate({ inputRange: [0, 1], outputRange: [-LOGO_WIDTH, LOGO_WIDTH] });

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => {}}>
      <View style={styles.container}>
        {/* Nền trắng che hết màn phía sau ngay từ đầu, chỉ còn logo */}
        <View style={styles.backdrop} />
        <Animated.View style={[styles.logoBox, logoStyle]}>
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
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: '#FFFFFF' },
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
