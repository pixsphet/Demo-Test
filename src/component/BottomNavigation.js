import { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, Platform } from 'react-native';
import { useNavigation, useNavigationState } from '@react-navigation/native';

import HomeIcon from '../../assets/icons/Homeicon.png';
import ChartIcon from '../../assets/icons/charticon.png'
import ProfileIcon from '../../assets/icons/profile.png';



const BottomNavigation = () => {
  const navigation = useNavigation();

  const currentRouteName = useNavigationState((state) => {
    const route = state?.routes?.[state.index];
    return route?.name ?? '';
  });

  const isActive = useMemo(() => ({
    Home: currentRouteName === 'HomeScreen',
    Chart: currentRouteName === 'ChartScreen',
    Profile: currentRouteName === 'ProfileScreen',
  }),
    [currentRouteName]
  );

  return (
    <View style={styles.container}>

      {/* Home */}
      <TouchableOpacity style={styles.tab} onPress={() => { navigation.navigate('HomeScreen') }}>
        <View style={[ styles.circle, isActive.Home && styles.activeCircle ]}>
          <Image source={HomeIcon} style={styles.icon} />
        </View>
        {isActive.Home && <Text style={[styles.label, { fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium', fontWeight: '600' }]}>หน้าหลัก</Text>}
      </TouchableOpacity>

      {/* Chart */}
      <TouchableOpacity style={styles.tab} onPress={() => { navigation.navigate('ChartScreen') }}>
        <View style={[ styles.circle, isActive.Chart && styles.activeCircle ]}>
          <Image source={ChartIcon} style={styles.icon} />
        </View>
        {isActive.Chart && <Text style={[styles.label, { fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium', fontWeight: '600' }]}>แสดงกราฟ</Text>}
      </TouchableOpacity>

      {/* Profile */}
      <TouchableOpacity style={styles.tab} onPress={() => { navigation.navigate('ProfileScreen') }}>
        <View style={[ styles.circle, isActive.Profile && styles.activeCircle ]}>
          <Image source={ProfileIcon} style={styles.icon} />
        </View>
        {isActive.Profile && <Text style={[styles.label, { fontFamily: Platform.OS === 'ios' ? 'Avenir Next' : 'sans-serif-medium', fontWeight: '600' }]}>บัญชี</Text>}
      </TouchableOpacity>
    </View>
  );
};

export default BottomNavigation;

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    height: 90,
    width: '100%',
    backgroundColor: '#EE82AB',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
    paddingTop: 12,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 5,
  },
  tab: {
    alignItems: 'center',
    width: 70,
  },
  circle: {
    backgroundColor: '#EE82AB',
    borderRadius: 50,
    width: 70,
    height: 70,
    justifyContent: 'center',
    alignItems: 'center',
    transform: [{ translateY: 0 }],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
    marginTop: -10,
  },
  activeCircle: {
    transform: [{ translateY: -20 }],
     backgroundColor: '#F2D9EE',
  },
  label: {
    fontSize: 12,
    color: '#FFFFFF',
    marginTop: -10,
    letterSpacing: 0.3,
  },
  icon: {
    width: 50,
    height: 50,
    resizeMode: 'contain',
    justifyContent: 'center'
  },
});
