import React, { useEffect, useRef } from 'react';
import { Animated, Image, Platform, Text } from 'react-native';
import { colors } from '../theme';

const NATIVE = Platform.OS !== 'web';
const AnimatedImage = Animated.createAnimatedComponent(Image);

// BrandMark pops in with a spring every time it mounts (splash, login, every screen header).
export function BrandMark({ size = 36, style, animate = true }) {
  const v = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) return;
    Animated.spring(v, {
      toValue: 1,
      friction: 5,
      tension: 85,
      useNativeDriver: NATIVE,
    }).start();
  }, [animate]);

  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const rotate = v.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] });
  const opacity = v.interpolate({ inputRange: [0, 0.55], outputRange: [0, 1], extrapolate: 'clamp' });

  return (
    <AnimatedImage
      source={require('../../assets/logo.png')}
      style={[{ width: size, height: size }, style, { opacity, transform: [{ scale }, { rotate }] }]}
      resizeMode="contain"
    />
  );
}

export function Wordmark({ size = 26, light = false, style }) {
  return (
    <Text style={[{ fontSize: size, fontWeight: '900', letterSpacing: 0.4, lineHeight: size * 1.18 }, style]}>
      <Text style={{ color: light ? '#fff' : colors.orange }}>MR. </Text>
      <Text style={{ color: light ? '#fff' : colors.green }}>MISTRI</Text>
    </Text>
  );
}
