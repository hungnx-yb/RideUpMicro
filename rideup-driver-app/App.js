import React, { useContext, useEffect } from 'react';
import { AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StripeProvider } from '@stripe/stripe-react-native';

import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import DriverDashboardScreen from './src/screens/DriverDashboardScreen';
import CreateTripScreen from './src/screens/CreateTripScreen';
import DriverTripsScreen from './src/screens/DriverTripsScreen';
import DriverProfileScreen from './src/screens/DriverProfileScreen';
import MarketplaceScreen from './src/screens/MarketplaceScreen';
import DriverOnboardingScreen from './src/screens/DriverOnboardingScreen';
import BookingChatScreen from './src/screens/BookingChatScreen';
import WalletScreen from './src/screens/WalletScreen';
import DriverReviewsScreen from './src/screens/DriverReviewsScreen';

import { NotificationProvider, NotificationContext } from './src/context/NotificationContext';
import NoelMusicPlayer from './src/components/NoelMusicPlayer';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabNavigator() {
  const { unreadCount, fetchUnreadCount } = useContext(NotificationContext) || { unreadCount: 0 };
  const { themeColors } = useTheme();

  // Provider được mount từ trước khi đăng nhập (chưa có token) nên phải tải lại số chưa đọc
  // + kết nối socket khi vào màn chính, và mỗi lần app quay lại foreground.
  useEffect(() => {
    if (!fetchUnreadCount) return undefined;
    fetchUnreadCount();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') fetchUnreadCount();
    });
    return () => sub.remove();
  }, [fetchUnreadCount]);

  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: themeColors.surface,
          borderTopColor: themeColors.tabBorder,
          borderTopWidth: 1,
          paddingTop: 8,
        },
        tabBarActiveTintColor: themeColors.primary,
        tabBarInactiveTintColor: '#64748B',
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          if (route.name === 'Dashboard') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Marketplace') {
            iconName = focused ? 'people' : 'people-outline';
          } else if (route.name === 'CreateTrip') {
            iconName = focused ? 'add-circle' : 'add-circle-outline';
          } else if (route.name === 'DriverTrips') {
            iconName = focused ? 'car' : 'car-outline';
          } else if (route.name === 'Notifications') {
            iconName = focused ? 'notifications' : 'notifications-outline';
          } else if (route.name === 'Profile') {
            iconName = focused ? 'person' : 'person-outline';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DriverDashboardScreen} options={{ tabBarLabel: 'Tổng quan' }} />
      <Tab.Screen name="Marketplace" component={MarketplaceScreen} options={{ tabBarLabel: 'Chợ Khách' }} />
      <Tab.Screen name="CreateTrip" component={CreateTripScreen} options={{ tabBarLabel: 'Tạo chuyến' }} />
      <Tab.Screen name="DriverTrips" component={DriverTripsScreen} options={{ tabBarLabel: 'Quản lý' }} />
      <Tab.Screen 
        name="Notifications" 
        component={NotificationsScreen} 
        options={{ 
          tabBarLabel: 'Thông báo',
          tabBarBadge: unreadCount > 0 ? unreadCount : null,
          tabBarBadgeStyle: { backgroundColor: '#ef4444', color: '#fff', fontSize: 10 }
        }} 
      />
      <Tab.Screen name="Profile" component={DriverProfileScreen} options={{ tabBarLabel: 'Hồ sơ' }} />
    </Tab.Navigator>
  );
}

const STRIPE_PUBLISHABLE_KEY = "pk_test_51Tnh1VCbDzrK5kTtfmmaD9oTXwuIzcgGGwn65xwB9vdB3JVuNQ7FALsVkad3s11A11MWmSqDwiV0Apq6GSWoqeLu00KUtkUqZ5";

import { navigationRef } from './src/services/navigationRef';

function AppContent() {
  const { theme, themeColors, isReady } = useTheme();
  const navStateRef = React.useRef(undefined);
  if (!isReady) return null;

  return (
    <NotificationProvider>
      <NavigationContainer
        key={theme}
        ref={navigationRef}
        initialState={navStateRef.current}
        onStateChange={(state) => {
          navStateRef.current = state;
        }}
      >
        <StatusBar style="dark" />
        <Stack.Navigator 
          initialRouteName="Login"
          screenOptions={{
            headerShown: false,
            cardStyle: { backgroundColor: themeColors.background }
          }}
        >
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Register" component={RegisterScreen} />
          <Stack.Screen name="DriverOnboarding" component={DriverOnboardingScreen} />
          <Stack.Screen name="MainTabs" component={MainTabNavigator} />
          <Stack.Screen name="Chat" component={BookingChatScreen} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} />
          <Stack.Screen name="Wallet" component={WalletScreen} />
          <Stack.Screen name="DriverReviews" component={DriverReviewsScreen} />
        </Stack.Navigator>
      </NavigationContainer>
      <NoelMusicPlayer />
    </NotificationProvider>
  );
}

export default function App() {
  return (
    <StripeProvider publishableKey={STRIPE_PUBLISHABLE_KEY}>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </StripeProvider>
  );
}
