import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export default function NoelInnerBackground() {
  const { isNoelTheme } = useTheme();
  if (!isNoelTheme) return null;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Image
        source={require('../../assets/images/noel-inner-bg.jpg')}
        style={styles.img}
        resizeMode="stretch"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 0,
    overflow: 'hidden',
  },
  img: {
    width: '100%',
    height: '100%',
  },
});
