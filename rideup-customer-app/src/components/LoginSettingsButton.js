import React, { useState } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export function AppSettingsModal({ visible, onClose }) {
  const { theme, isNoelTheme, themeColors, soundEnabled, setTheme, setSoundEnabled } = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          style={styles.card}
          activeOpacity={1}
          onPress={(e) => e?.stopPropagation?.()}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Cài đặt ứng dụng</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>Chủ đề giao diện</Text>
          <View style={styles.themeRow}>
            <TouchableOpacity
              style={[
                styles.themeOption,
                theme === 'default' && {
                  borderColor: '#0ea5e9',
                  backgroundColor: '#F0F9FF',
                },
              ]}
              onPress={() => setTheme('default')}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.themeIconWrap,
                  { backgroundColor: theme === 'default' ? '#0ea5e9' : '#E2E8F0' },
                ]}
              >
                <Ionicons
                  name="sunny-outline"
                  size={20}
                  color={theme === 'default' ? '#FFFFFF' : '#475569'}
                />
              </View>
              <Text
                style={[
                  styles.themeName,
                  theme === 'default' && { color: '#0284c7' },
                ]}
              >
                Mặc định
              </Text>
              <Text style={styles.themeSub}>Xanh VinFlash</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.themeOption,
                theme === 'noel' && {
                  borderColor: '#C81E1E',
                  backgroundColor: '#FEF2F2',
                },
              ]}
              onPress={() => setTheme('noel')}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.themeIconWrap,
                  { backgroundColor: theme === 'noel' ? '#C81E1E' : '#E2E8F0' },
                ]}
              >
                <Ionicons
                  name="snow-outline"
                  size={20}
                  color={theme === 'noel' ? '#FFFFFF' : '#475569'}
                />
              </View>
              <Text
                style={[
                  styles.themeName,
                  theme === 'noel' && { color: '#B91C1C' },
                ]}
              >
                Giáng sinh
              </Text>
              <Text style={styles.themeSub}>Noel & tuyết rơi</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          <View style={styles.soundRow}>
            <View style={styles.soundInfo}>
              <View
                style={[
                  styles.soundIconWrap,
                  {
                    backgroundColor:
                      isNoelTheme && soundEnabled ? '#FEE2E2' : '#F1F5F9',
                  },
                ]}
              >
                <Ionicons
                  name={soundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
                  size={20}
                  color={isNoelTheme && soundEnabled ? '#C81E1E' : '#64748B'}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.soundTitle}>Âm thanh nền</Text>
                <Text style={styles.soundSub}>
                  {isNoelTheme
                    ? soundEnabled
                      ? 'Đang bật nhạc Giáng sinh'
                      : 'Đã tắt nhạc nền'
                    : 'Chỉ phát khi chọn chủ đề Giáng sinh'}
                </Text>
              </View>
            </View>
            <Switch
              value={soundEnabled}
              onValueChange={setSoundEnabled}
              trackColor={{ false: '#CBD5E1', true: isNoelTheme ? '#FCA5A5' : '#BAE6FD' }}
              thumbColor={
                soundEnabled
                  ? isNoelTheme
                    ? '#C81E1E'
                    : '#0ea5e9'
                  : '#F8FAFC'
              }
            />
          </View>

          <TouchableOpacity
            style={[styles.doneBtn, { backgroundColor: themeColors.primary }]}
            onPress={onClose}
            activeOpacity={0.85}
          >
            <Text style={styles.doneBtnText}>Xong</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

export default function LoginSettingsButton() {
  const [visible, setVisible] = useState(false);
  const { isNoelTheme, themeColors } = useTheme();

  return (
    <>
      <TouchableOpacity
        style={[
          styles.gearButton,
          isNoelTheme ? styles.gearButtonNoel : styles.gearButtonDefault,
        ]}
        onPress={() => setVisible(true)}
        activeOpacity={0.8}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityLabel="Cài đặt giao diện và âm thanh"
      >
        <Ionicons name="settings-outline" size={22} color={themeColors.primary} />
      </TouchableOpacity>

      <AppSettingsModal visible={visible} onClose={() => setVisible(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  gearButton: {
    position: 'absolute',
    top: Platform.OS === 'android' ? 44 : 56,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  gearButtonNoel: {
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.95)',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  gearButtonDefault: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  themeRow: { flexDirection: 'row', gap: 12 },
  themeOption: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  themeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  themeName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  themeSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  divider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 18 },
  soundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  soundInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  soundIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soundTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  soundSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  doneBtn: {
    marginTop: 20,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  doneBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
