import React from 'react';
import { Image, Text } from 'react-native';
import { colors } from '../theme';

export function BrandMark({ size = 36, style }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
    />
  );
}

export function Wordmark({ size = 26, light = false, style }) {
  return (
    <Text style={[{ fontSize: size, fontWeight: '900', letterSpacing: 0.4, lineHeight: size * 1.18 }, style]}>
      <Text style={{ color: light ? '#fff' : colors.orange }}>APNA </Text>
      <Text style={{ color: light ? '#fff' : colors.green }}>MISTRI</Text>
    </Text>
  );
}
