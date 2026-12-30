import React from 'react';
import { Image, Text } from 'react-native';
import { colors } from '../theme';

export function BrandMark({ size = 36, style }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={[{ width: size, height: size, borderRadius: Math.round(size * 0.22) }, style]}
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
