import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  CloudUpload,
  Home,
  List,
  Settings,
  Target,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

/** Single source for sidebar links, routes and page titles. */
export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'داشبورد', icon: Home },
  { path: '/transactions', label: 'تاریخچه تراکنش‌ها', icon: List },
  { path: '/reports/monthly', label: 'گزارش ماهانه', icon: CalendarDays },
  { path: '/reports/yearly', label: 'گزارش سالانه', icon: BarChart3 },
  { path: '/reports/range', label: 'گزارش بازه دلخواه', icon: CalendarRange },
  { path: '/budget', label: 'بودجه', icon: Target },
  { path: '/backup', label: 'پشتیبان‌گیری', icon: CloudUpload },
  { path: '/settings', label: 'تنظیمات', icon: Settings },
];
