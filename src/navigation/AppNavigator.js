// src/navigation/AppNavigator.js
import React, { useEffect, useState } from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import auth from '@react-native-firebase/auth';
import { ROUTES } from './routes';
import { useTheme, makeNavigationTheme } from '../theme/ThemeProvider';
import { initRemoteConfig } from '../config/remoteConfig';

import HomeScreen from '../screens/HomeScreen';
import AddListScreen from '../screens/AddListScreen';
import CalendarScreen from '../screens/CalendarScreen';
import SelectBankScreen from '../screens/SelectBankScreen';
import ChartScreen from '../screens/ChartScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SelectCalendarScreen from '../screens/SelectCalendarScreen';
import EditProfileScreen from '../screens/EditProfileScreen';
import EmailAuthScreen from '../screens/EmailAuthScreen';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { isDark, colors } = useTheme();
  const navTheme = makeNavigationTheme(isDark, colors, DefaultTheme, DarkTheme);
  const USE_TEST_OTP = true;

  const [isUserLoggedIn, setIsUserLoggedIn] = useState(null);

  useEffect(() => {
    (async () => { await initRemoteConfig(); })();
  }, []);

  useEffect(() => {
    let unsub;
    try {
      if (__DEV__ && USE_TEST_OTP) {
        auth().settings.appVerificationDisabledForTesting = true;
      }
      unsub = auth().onAuthStateChanged(u => setIsUserLoggedIn(!!u));
    } catch (e) {
      console.error('[AppNavigator] Firebase Auth error:', e.message);
      console.error('[AppNavigator] Make sure you rebuild the app with: npx expo run:ios');
      setIsUserLoggedIn(false);
    }
    return () => {
      if (unsub) unsub();
    };
  }, []);


  if (isUserLoggedIn === null) return null;

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        initialRouteName={isUserLoggedIn ? ROUTES.Home : ROUTES.EmailAuth}
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name={ROUTES.EmailAuth} component={EmailAuthScreen} />
        <Stack.Screen name={ROUTES.Home} component={HomeScreen} />
        <Stack.Screen name={ROUTES.AddList} component={AddListScreen} />
        <Stack.Screen name={ROUTES.Calendar} component={CalendarScreen} />
        <Stack.Screen name={ROUTES.SelectBank} component={SelectBankScreen} />
        <Stack.Screen name={ROUTES.Chart} component={ChartScreen} />
        <Stack.Screen name={ROUTES.Profile} component={ProfileScreen} />
        <Stack.Screen name={ROUTES.SelectCalendar} component={SelectCalendarScreen} />
        <Stack.Screen name={ROUTES.EditProfile} component={EditProfileScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
