import { StyleSheet, Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

export const COLORS = {
  // Theme bases
  bgDark: '#0A0E17',
  bgCard: 'rgba(21, 27, 41, 0.85)',
  bgCardLight: 'rgba(30, 41, 59, 0.95)',
  borderLight: 'rgba(255, 255, 255, 0.08)',
  borderFocus: 'rgba(0, 229, 255, 0.5)',
  
  // Neon Palette
  primary: '#00E5FF',       // Neon Cyan
  primaryDark: '#00B0FF',   // Electric Blue
  secondary: '#7C4DFF',     // Neon Violet
  accent: '#FF007F',        // Neon Pink
  
  // Statuses
  success: '#00E676',       // Emerald Green
  warning: '#FFC400',       // Amber Yellow
  error: '#FF1744',         // Cyber Crimson
  info: '#29B6F6',          // Cyan Light
  
  // Typography Neutral
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8', // Slate grey
  textMuted: '#64748B',     // Dark slate grey
  
  // Overlay overlays
  glassBg: 'rgba(15, 23, 42, 0.75)',
};

export const GRADIENTS = {
  bg: [COLORS.bgDark, '#121824'],
  card: ['rgba(30, 41, 59, 0.4)', 'rgba(15, 23, 42, 0.6)'],
  primary: [COLORS.primary, COLORS.primaryDark],
  accent: [COLORS.secondary, '#536DFE'],
  success: [COLORS.success, '#00C853'],
  error: [COLORS.error, '#D50000'],
  scan: ['rgba(0, 229, 255, 0.1)', 'rgba(0, 229, 255, 0.0)'],
};

export const GLOBAL_STYLES = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bgDark,
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  titleLarge: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 0.5,
  },
  titleMedium: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 20,
  },
  
  // Glassmorphic Card Style
  glassCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 20,
    marginVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  
  // Buttons
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  secondaryButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: 'rgba(255,255,255,0.03)',
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 0.5,
  },
  
  // Badges
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  
  // Row settings
  flexRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  spaceBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
