import React from 'react';
import { ImageBackground, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function NoelBanner({
  title = 'Chúc bác tài Giáng sinh an lành',
  subtitle = 'Vạn dặm bình an & thật nhiều chuyến xe mùa lễ',
}) {
  const { isNoelTheme } = useTheme();
  if (!isNoelTheme) return null;

  return (
    <View style={styles.shadowWrap}>
      <ImageBackground
        source={require('../../assets/images/noel-banner-bg.jpg')}
        style={styles.banner}
        imageStyle={styles.bannerImg}
        resizeMode="cover"
      >
        <View style={styles.content}>
          <View style={styles.badge}>
            <Ionicons name="snow" size={11} color="#FEF2F2" />
            <Text style={styles.badgeText}>MÙA LỄ HỘI</Text>
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  shadowWrap: {
    borderRadius: 18,
    marginBottom: 16,
    shadowColor: '#7F1D1D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 5,
  },
  banner: {
    borderRadius: 18,
    overflow: 'hidden',
    paddingVertical: 16,
    paddingHorizontal: 18,
    minHeight: 96,
    justifyContent: 'center',
  },
  bannerImg: { borderRadius: 18 },
  content: { maxWidth: '72%' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 6,
  },
  badgeText: { color: '#FEF2F2', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  title: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginBottom: 3 },
  subtitle: { color: 'rgba(254,242,242,0.92)', fontSize: 12, lineHeight: 17 },
});
