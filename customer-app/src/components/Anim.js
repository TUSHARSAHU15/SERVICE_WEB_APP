import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable } from 'react-native';

// Native driver works on iOS/Android. On web, Animated falls back to JS driver.
const NATIVE = Platform.OS !== 'web';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Reveal: fades and slides/zooms its children in on mount.
 * from: 'up' | 'down' | 'left' | 'right' | 'zoom' | 'fade'
 */
export function Reveal({ children, delay = 0, duration = 420, from = 'up', style, ...rest }) {
  const a = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(a, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start();
  }, []);

  const dist = from === 'left' || from === 'right' ? 26 : 18;
  const translateX = from === 'left' ? a.interpolate({ inputRange: [0, 1], outputRange: [dist, 0] })
    : from === 'right' ? a.interpolate({ inputRange: [0, 1], outputRange: [-dist, 0] }) : 0;
  const translateY = from === 'up' ? a.interpolate({ inputRange: [0, 1], outputRange: [dist, 0] })
    : from === 'down' ? a.interpolate({ inputRange: [0, 1], outputRange: [-dist, 0] }) : 0;
  const scale = from === 'zoom' ? a.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) : 1;

  return (
    <Animated.View
      style={[style, { opacity: a, transform: [{ translateX }, { translateY }, { scale }] }]}
      {...rest}
    >
      {children}
    </Animated.View>
  );
}

/**
 * PressScale: springy press feedback for buttons and cards.
 */
export function PressScale({ children, style, onPress, disabled, activeScale = 0.96, onPressIn, onPressOut, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;

  const animateTo = (v) => {
    Animated.spring(scale, { toValue: v, speed: 40, bounciness: 5, useNativeDriver: NATIVE }).start();
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={(e) => { animateTo(activeScale); if (onPressIn) onPressIn(e); }}
      onPressOut={(e) => { animateTo(1); if (onPressOut) onPressOut(e); }}
      style={[style, { transform: [{ scale }] }]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

/**
 * Pulse: gentle breathing loop for logos, badges and highlights.
 */
export function Pulse({ children, style, min = 0.97, max = 1.03, duration = 1100 }) {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: NATIVE }),
        Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: NATIVE }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [min, max] });
  const opacity = v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  return <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>{children}</Animated.View>;
}

/**
 * ScreenEnter: whole-screen enter animation (fade + small lift).
 */
export function ScreenEnter({ children, style, ...rest }) {
  return (
    <Reveal duration={380} from="up" style={[{ flex: 1 }, style]} {...rest}>
      {children}
    </Reveal>
  );
}
