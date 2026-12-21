import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView, Image, ImageBackground,
  Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { apiService, isDriverProfileMissing } from '../services/apiService';
import { chatSocket } from '../services/chatSocket';
import LogoLoadingOverlay, { LOGO_ANIMATION_MS } from '../components/LogoLoadingOverlay';
import { isNoelTheme } from '../config/seasonalTheme';
import NoelSnowOverlay from '../components/NoelSnowOverlay';

// Chờ logo chạy đủ một lượt rồi mới vào app
const MIN_LOADING_MS = LOGO_ANIMATION_MS;

const COLORS = isNoelTheme
  ? { background: '#F8FAFC', surface: '#FFFFFF', primary: '#C81E1E', text: '#0F172A', textMuted: '#64748B', error: '#dc2626', border: '#E2E8F0' }
  : { background: '#F8FAFC', surface: '#FFFFFF', primary: '#0ea5e9', text: '#0F172A', textMuted: '#64748B', error: '#ef4444', border: '#E2E8F0' };
const SIZES = { base: 8, small: 12, font: 14, medium: 16, large: 20, extraLarge: 24, title: 32 };

const LoginScreen = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // Vị trí logo trên màn đăng nhập: màn chờ bắt đầu từ đây rồi dịch logo xuống giữa màn hình
  const logoRef = useRef(null);
  const [logoRect, setLogoRect] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');

  const openForgotModal = () => {
    setForgotEmail(email.trim());
    setForgotError('');
    setForgotModalVisible(true);
  };

  const handleForgotPassword = async () => {
    const trimmedEmail = forgotEmail.trim();
    if (!trimmedEmail) {
      setForgotError('Vui lòng nhập email tài khoản tài xế');
      return;
    }
    setForgotError('');
    setForgotLoading(true);
    try {
      const response = await apiService.forgotPassword(trimmedEmail);
      if (response.data?.code === 1000) {
        setForgotModalVisible(false);
        setEmail(trimmedEmail);
        setPassword('');
        Alert.alert(
          'Thành công',
          'Mật khẩu mới đã được gửi về email của bạn. Vui lòng kiểm tra hộp thư và đăng nhập lại.'
        );
      } else {
        setForgotError(response.data?.message || 'Không thể đặt lại mật khẩu.');
      }
    } catch (error) {
      const backendCode = error.response?.data?.code;
      const backendMsg = error.response?.data?.message || error.message || 'Không thể kết nối đến máy chủ.';
      if (backendCode === 1005) {
        setForgotError('Không tìm thấy tài khoản tài xế đã xác minh với email này.');
      } else {
        setForgotError(backendMsg);
      }
    } finally {
      setForgotLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ Email và mật khẩu');
      return;
    }
    setErrorMsg('');
    const rect = await new Promise((resolve) => {
      if (!logoRef.current?.measureInWindow) return resolve(null);
      logoRef.current.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
    });
    setLogoRect(rect);
    setLoading(true);
    let navigated = false;
    // Màn logo chạy đủ một lượt, kể cả khi server trả về rất nhanh
    const startedAt = Date.now();
    const waitMinLoading = () => new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, MIN_LOADING_MS - (Date.now() - startedAt))));

    try {
      const response = await apiService.login(email, password);

      if (response.data.code === 1000) {
        const token = response.data.result.token;
        await AsyncStorage.setItem('accessToken', token);

        // Mở kết nối Chat Socket ngay sau khi lưu token
        chatSocket.connect();

        // Kiểm tra hồ sơ tài xế & trạng thái phê duyệt
        try {
          const profileRes = await apiService.getMyDriverProfile();
          const driverData = profileRes?.data?.result;

          if (driverData && driverData.status === 'APPROVED' && driverData.isFaceEnrolled) {
            await waitMinLoading();
            navigated = true;
            navigation.replace('MainTabs');
          } else {
            await waitMinLoading();
            navigated = true;
            navigation.replace('DriverOnboarding');
          }
        } catch (profileErr) {
          if (isDriverProfileMissing(profileErr)) {
            // Chưa có hồ sơ driver -> chuyển ngay vào màn hình Onboarding
            await waitMinLoading();
            navigated = true;
            navigation.replace('DriverOnboarding');
          } else {
            // Lỗi mạng/server tạm thời: không đẩy nhầm sang màn đăng ký
            setErrorMsg('Không tải được hồ sơ tài xế. Vui lòng thử lại.');
          }
        }
      } else {
        setErrorMsg(response.data.message || 'Sai thông tin đăng nhập');
      }
    } catch (error) {
      console.log(error);
      const backendMsg = error.response?.data?.message || error.message || 'Không thể kết nối đến máy chủ.';
      const backendCode = error.response?.data?.code;
      if (backendCode === 1007) {
        setErrorMsg('Tài khoản không tồn tại.');
      } else if (backendCode === 2017) {
        // Tài khoản bị admin tạm khóa: hiện hộp thông báo kèm lý do (nội dung do server trả về)
        // Tắt màn chờ logo trước rồi mới hiện thông báo (tránh hộp thoại bị đóng theo màn chờ trên iOS)
        await waitMinLoading();
        setLoading(false);
        setTimeout(() => Alert.alert('Tài khoản bị tạm khóa', backendMsg), 300);
      } else {
        setErrorMsg(backendMsg);
      }
    } finally {
      // Đã chuyển màn: giữ màn logo đến khi màn Đăng nhập bị gỡ, tránh lộ màn Đăng nhập trong lúc chuyển trang
      if (!navigated) {
        await waitMinLoading();
        setLoading(false);
      }
    }
  };

  const screenContent = (
    <SafeAreaView style={[styles.container, isNoelTheme && { backgroundColor: 'transparent' }]}>
      {isNoelTheme && !loading ? <NoelSnowOverlay count={18} /> : null}
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }} enabled={Platform.OS === 'ios'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.headerContainer}>
            <Image
              ref={logoRef}
              source={
                isNoelTheme
                  ? require('../../assets/images/vinflash-logo-noel.png')
                  : require('../../assets/images/vinflash-logo.png')
              }
              // Ẩn logo gốc khi màn chờ đang hiện (logo đã "bay" sang màn chờ)
              style={[styles.logoImage, isNoelTheme && styles.logoImageNoel, loading && { opacity: 0 }]}
              resizeMode="contain"
              accessibilityLabel="VINFLASH"
            />
            <Text style={[styles.subText, isNoelTheme && styles.subTextNoel, loading && { opacity: 0 }]}>Cùng nhau đi muôn nơi</Text>
          </View>

          <View style={[styles.formContainer, loading && { opacity: 0 }]}>
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={[styles.input, isNoelTheme && styles.inputNoel]} placeholder="Nhập email của bạn" placeholderTextColor={COLORS.textMuted}
                value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
                autoComplete="off" textContentType="none" importantForAutofill="no"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Mật khẩu</Text>
              <View style={[styles.passwordWrapper, isNoelTheme && styles.inputNoel]}>
                <TextInput
                  style={styles.passwordInput} placeholder="Nhập mật khẩu" placeholderTextColor={COLORS.textMuted}
                  secureTextEntry={!showPassword} value={password} onChangeText={setPassword}
                  autoComplete="off" textContentType="oneTimeCode" importantForAutofill="no"
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                  <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.forgotLink} onPress={openForgotModal} disabled={loading}>
                <Text style={styles.forgotLinkText}>Quên mật khẩu?</Text>
              </TouchableOpacity>
            </View>

          <TouchableOpacity
            style={[styles.loginButton, isNoelTheme && styles.loginButtonNoel]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.loginButtonText}>ĐĂNG NHẬP</Text>}
          </TouchableOpacity>

            <View style={[styles.footer, loading && { opacity: 0 }]}>
              <Text style={[styles.footerText, isNoelTheme && styles.footerTextNoel]}>Chưa có tài khoản? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('Register')}>
                <Text style={styles.registerText}>Đăng ký ngay</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Nút hỗ trợ góc trên bên phải, giống màn Hồ sơ */}
      {!loading ? (
        <TouchableOpacity
          style={styles.supportButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          onPress={() =>
            Alert.alert(
              'Hỗ trợ & Khiếu nại',
              'Liên hệ tổng đài 1900 1900 hoặc tới văn phòng để được hỗ trợ.',
              [
                { text: 'Đóng', style: 'cancel' },
                { text: 'Gọi 1900 1900', onPress: () => Linking.openURL('tel:19001900') },
              ]
            )
          }
        >
          <Ionicons name="headset" size={24} color={COLORS.primary} />
        </TouchableOpacity>
      ) : null}

      <Modal
        visible={forgotModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !forgotLoading && setForgotModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Quên mật khẩu</Text>
            <Text style={styles.modalDesc}>
              Nhập email tài khoản tài xế đã đăng ký. Hệ thống sẽ tạo mật khẩu mới ngẫu nhiên và gửi về email của bạn.
            </Text>

            {forgotError ? <Text style={styles.modalErrorText}>{forgotError}</Text> : null}

            <TextInput
              style={styles.input}
              placeholder="Nhập email của bạn"
              placeholderTextColor={COLORS.textMuted}
              value={forgotEmail}
              onChangeText={setForgotEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              editable={!forgotLoading}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancelBtn]}
                onPress={() => setForgotModalVisible(false)}
                disabled={forgotLoading}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalSubmitBtn]}
                onPress={handleForgotPassword}
                disabled={forgotLoading}
              >
                {forgotLoading ? (
                  <ActivityIndicator color={COLORS.surface} />
                ) : (
                  <Text style={styles.modalSubmitText}>Gửi mật khẩu</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* Màn chờ logo VINFLASH trong lúc đăng nhập */}
      <LogoLoadingOverlay visible={loading} fromRect={logoRect} />
    </SafeAreaView>
  );

  if (isNoelTheme) {
    return (
      <ImageBackground
        source={require('../../assets/images/noel-login-bg.jpg')}
        style={styles.bgImage}
        resizeMode="cover"
      >
        {screenContent}
      </ImageBackground>
    );
  }

  return screenContent;
};

const styles = StyleSheet.create({
  bgImage: { flex: 1, width: '100%', height: '100%' },
  container: { flex: 1, backgroundColor: COLORS.background },
  supportButton: { position: 'absolute', top: Platform.OS === 'android' ? 44 : 56, right: 20, padding: 8, backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)' },
  content: { padding: 24, paddingTop: Platform.OS === 'ios' ? 92 : 108, minHeight: '100%' },
  headerContainer: { alignItems: 'center', marginBottom: 42 },
  logoText: { fontSize: 48, fontWeight: 'bold', color: COLORS.text, letterSpacing: 1 },
  logoImage: { width: 240, height: 120 },
  logoImageNoel: { width: 256, height: 142 },
  subText: { fontSize: SIZES.medium, color: COLORS.textMuted, marginTop: 8 },
  subTextNoel: { color: '#475569', fontWeight: '500', marginTop: 4 },
  formContainer: { width: '100%' },
  inputContainer: { marginBottom: 18 },
  label: { color: COLORS.text, fontSize: SIZES.font, marginBottom: 8, fontWeight: '600' },
  input: {
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 16, padding: 16, color: COLORS.text, fontSize: SIZES.medium,
  },
  inputNoel: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(255, 255, 255, 0.9)',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  passwordWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16,
  },
  passwordInput: { flex: 1, padding: 16, color: COLORS.text, fontSize: SIZES.medium },
  eyeBtn: { paddingHorizontal: 16 },
  loginButton: {
    backgroundColor: COLORS.primary, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 20,
    alignItems: 'center', justifyContent: 'center', marginTop: 10,
    shadowColor: COLORS.primary, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3, shadowRadius: 12, elevation: 5,
  },
  loginButtonNoel: {
    backgroundColor: '#C81E1E',
    borderRadius: 16,
    paddingVertical: 17,
    borderWidth: 1,
    borderColor: '#EF4444',
    shadowColor: '#7F1D1D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 14,
    elevation: 6,
  },
  loginButtonText: { color: '#FFFFFF', fontSize: SIZES.medium, fontWeight: 'bold', letterSpacing: 1.2 },
  errorText: { color: COLORS.error, fontSize: SIZES.font, marginBottom: 16, textAlign: 'center', fontWeight: '500' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  footerText: { color: COLORS.textMuted, fontSize: SIZES.medium },
  footerTextNoel: { color: '#334155' },
  registerText: { color: COLORS.primary, fontWeight: 'bold', fontSize: SIZES.medium },
  forgotLink: { alignSelf: 'flex-end', marginTop: 10 },
  forgotLinkText: { color: COLORS.primary, fontSize: SIZES.font, fontWeight: '600' },
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  modalCard: {
    width: '100%', backgroundColor: COLORS.surface, borderRadius: 16, padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 16, elevation: 8,
  },
  modalTitle: { fontSize: SIZES.large, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  modalDesc: { fontSize: SIZES.font, color: COLORS.textMuted, marginBottom: 16, lineHeight: 20 },
  modalErrorText: { color: COLORS.error, fontSize: SIZES.font, marginBottom: 12 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 20 },
  modalBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  modalCancelBtn: { backgroundColor: '#F1F5F9' },
  modalCancelText: { color: COLORS.text, fontWeight: '600', fontSize: SIZES.font },
  modalSubmitBtn: { backgroundColor: COLORS.primary },
  modalSubmitText: { color: COLORS.surface, fontWeight: 'bold', fontSize: SIZES.font },
});

export default LoginScreen;
