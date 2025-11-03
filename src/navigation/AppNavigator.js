// src/navigation/AppNavigator.js
import React, { useEffect, useState } from 'react';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import auth from '@react-native-firebase/auth';
import { ROUTES } from './routes';
import { useTheme, makeNavigationTheme } from '../theme/ThemeProvider';
import { initRemoteConfig } from '../config/remoteConfig';

import PhoneScreen from '../../src/screens/PhoneScreen';
import OTPScreen from '../../src/screens/OTPScreen';
import HomeScreen from '../../src/screens/HomeScreen';
import AddListScreen from '../../src/screens/AddListScreen';
import CalendarScreen from '../../src/screens/CalendarScreen';
import SignupProfileScreen from '../../src/screens/SignupProfileScreen';
import SelectBankScreen from '../../src/screens/SelectBankScreen';
import ChartScreen from '../../src/screens/ChartScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SelectCalendarScreen from '../../src/screens/SelectCalendarScreen';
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
    if (__DEV__ && USE_TEST_OTP) {
      auth().settings.appVerificationDisabledForTesting = true;
    }
    const unsub = auth().onAuthStateChanged(u => setIsUserLoggedIn(!!u));
    return unsub;
  }, []);


  if (isUserLoggedIn === null) return null;

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        initialRouteName={isUserLoggedIn ? ROUTES.Home : ROUTES.EmailAuth}
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name={ROUTES.EmailAuth} component={EmailAuthScreen} />
        <Stack.Screen name={ROUTES.Phone} component={PhoneScreen} />
        <Stack.Screen name={ROUTES.OTP} component={OTPScreen} />
        <Stack.Screen name={ROUTES.Home} component={HomeScreen} />
        <Stack.Screen name={ROUTES.AddList} component={AddListScreen} />
        <Stack.Screen name={ROUTES.Calendar} component={CalendarScreen} />
        <Stack.Screen name={ROUTES.SignupProfile} component={SignupProfileScreen} />
        <Stack.Screen name={ROUTES.SelectBank} component={SelectBankScreen} />
        <Stack.Screen name={ROUTES.Chart} component={ChartScreen} />
        <Stack.Screen name={ROUTES.Profile} component={ProfileScreen} />
        <Stack.Screen name={ROUTES.SelectCalendar} component={SelectCalendarScreen} />
        <Stack.Screen name={ROUTES.EditProfile} component={EditProfileScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
