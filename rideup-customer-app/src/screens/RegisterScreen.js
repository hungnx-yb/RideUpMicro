import React, { useState } from 'react';
import { THEME_COLORS, registerThemeRefresh } from '../config/seasonalTheme';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  StyleSheet, 
  SafeAreaView, 
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { apiService } from '../services/apiService';

const buildColors = () => ({ background: THEME_COLORS.background, surface: THEME_COLORS.surface, primary: THEME_COLORS.primary, text: '#0F172A', textMuted: '#64748B', error: '#ef4444', border: '#E2E8F0', success: '#10b981' });
const COLORS = buildColors();
const SIZES = { base: 8, small: 12, medium: 16, large: 20, extraLarge: 28, title: 32 };

const RegisterScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({ fullName: '', password: '', email: '', phoneNumber: '' });

  const handleRegister = async () => {
    const payload = {
      fullName: formData.fullName.trim(),
      email: formData.email.trim(),
      phoneNumber: formData.phoneNumber.trim(),
      password: formData.password,
      role: 'CUSTOMER',
    };

    if (!payload.fullName || !payload.password || !payload.email || !payload.phoneNumber) {
      alert('Vui lòng nhập đầy đủ Tên, Email, Số điện thoại và Mật khẩu!');
      return;
    }

    if (!/^0\d{9}$/.test(payload.phoneNumber)) {
      alert('Số điện thoại không hợp lệ (10 chữ số, bắt đầu bằng 0)!');
      return;
    }
    
    setLoading(true);
    try {
      const response = await apiService.register(payload);
      if (response.data.code === 1000) {
        alert('Đăng ký thành công! Vui lòng kiểm tra email để xác thực.');
        navigation.goBack();
      } else {
        alert(response.data.message || 'Đăng ký thất bại!');
      }
    } catch (error) {
      console.log('Register error:', error?.response?.data || error?.message || error);
      alert(error?.response?.data?.message || 'Đã xảy ra lỗi khi đăng ký. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Đăng Ký</Text>
          <Text style={styles.subtitle}>Tạo tài khoản VINFLASH để bắt đầu</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Họ và Tên *</Text>
            <TextInput
              style={styles.input}
              value={formData.fullName}
              onChangeText={(text) => setFormData({...formData, fullName: text})}
              placeholder="VD: Nguyễn Văn A"
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Email *</Text>
            <TextInput
              style={styles.input}
              value={formData.email}
              onChangeText={(text) => setFormData({...formData, email: text})}
              placeholder="VD: user@example.com"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Số điện thoại *</Text>
            <TextInput
              style={styles.input}
              value={formData.phoneNumber}
              onChangeText={(text) => setFormData({...formData, phoneNumber: text.replace(/[^0-9]/g, '')})}
              placeholder="VD: 0912345678"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Mật khẩu *</Text>
            <TextInput
              style={styles.input}
              value={formData.password}
              onChangeText={(text) => setFormData({...formData, password: text})}
              placeholder="Mật khẩu của bạn"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
            />
          </View>

          <TouchableOpacity style={styles.registerBtn} onPress={handleRegister} disabled={loading}>
            {loading ? <ActivityIndicator color={COLORS.background} /> : <Text style={styles.registerBtnText}>ĐĂNG KÝ NGAY</Text>}
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Đã có tài khoản? </Text>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={styles.loginText}>Đăng nhập</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const buildStyles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 24, justifyContent: 'center', minHeight: '100%' },
  title: { fontSize: SIZES.title, fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  subtitle: { fontSize: SIZES.medium, color: COLORS.textMuted, marginBottom: 32 },
  
  inputGroup: { marginBottom: 20 },
  rowInputs: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: COLORS.text, marginBottom: 8, fontSize: SIZES.medium },
  input: { backgroundColor: COLORS.surface, color: COLORS.text, borderRadius: 16, padding: 16, fontSize: SIZES.medium, borderWidth: 1, borderColor: COLORS.border },
  
  registerBtn: { backgroundColor: COLORS.primary, padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 16 },
  registerBtnText: { color: COLORS.background, fontWeight: 'bold', fontSize: SIZES.medium },
  
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 32 },
  footerText: { color: COLORS.textMuted, fontSize: SIZES.medium },
  loginText: { color: COLORS.primary, fontWeight: 'bold', fontSize: SIZES.medium }
});
let styles = buildStyles();
registerThemeRefresh(() => {
  Object.assign(COLORS, buildColors());
  styles = buildStyles();
});

export default RegisterScreen;



