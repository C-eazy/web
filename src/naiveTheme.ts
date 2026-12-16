import type { GlobalThemeOverrides } from 'naive-ui'

export const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#1A3D7F',
    primaryColorHover: '#2F5FA8',
    primaryColorPressed: '#153268',
    primaryColorSuppl: '#2F5FA8',
    borderRadius: '6px',
    fontFamily: '"Segoe UI", "Microsoft YaHei", sans-serif',
    fontSize: '13px',
    fontSizeSmall: '12px',
    fontSizeMedium: '13px',
    heightSmall: '24px',
    heightMedium: '28px',
    heightLarge: '32px',
  },
  Button: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
    paddingMedium: '0 10px',
  },
  Input: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
  },
  InternalSelection: {
    heightMedium: '28px',
    fontSizeMedium: '13px',
  },
}
