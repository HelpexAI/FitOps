import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  BarChart3,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Command,
  Download,
  Eye,
  EyeOff,
  Filter,
  Footprints,
  Home,
  IdCard,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";

export type IconName =
  | "dashboard"
  | "group"
  | "qr"
  | "walk"
  | "receipt"
  | "chart"
  | "badge"
  | "campaign"
  | "settings"
  | "payments"
  | "schedule"
  | "person"
  | "search"
  | "plus"
  | "check"
  | "warning"
  | "close"
  | "logout"
  | "menu"
  | "chat"
  | "sun"
  | "moon"
  | "lock"
  | "eye"
  | "eyeOff"
  | "download"
  | "print"
  | "arrowRight"
  | "home"
  | "chevronDown"
  | "chevronRight"
  | "moreHorizontal"
  | "command"
  | "building"
  | "wallet"
  | "shield"
  | "filter"
  | "calendar"
  | "phone"
  | "edit";

interface IconProps {
  name: IconName;
  className?: string;
  strokeWidth?: number;
}

export function Icon({
  name,
  className = "h-4 w-4 shrink-0",
  strokeWidth = 1.75,
}: IconProps) {
  const props = {
    className,
    strokeWidth,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "dashboard":
      return <LayoutDashboard {...props} />;
    case "group":
      return <Users {...props} />;
    case "qr":
      return <QrCode {...props} />;
    case "walk":
      return <Footprints {...props} />;
    case "receipt":
      return <Receipt {...props} />;
    case "chart":
      return <BarChart3 {...props} />;
    case "badge":
      return <IdCard {...props} />;
    case "campaign":
      return <Megaphone {...props} />;
    case "settings":
      return <Settings {...props} />;
    case "payments":
      return <Banknote {...props} />;
    case "schedule":
      return <Clock {...props} />;
    case "person":
      return <User {...props} />;
    case "search":
      return <Search {...props} />;
    case "plus":
      return <Plus {...props} />;
    case "check":
      return <Check {...props} />;
    case "warning":
      return <AlertTriangle {...props} />;
    case "close":
      return <X {...props} />;
    case "logout":
      return <LogOut {...props} />;
    case "menu":
      return <Menu {...props} />;
    case "chat":
      return <MessageSquare {...props} />;
    case "sun":
      return <Sun {...props} />;
    case "moon":
      return <Moon {...props} />;
    case "lock":
      return <Lock {...props} />;
    case "eye":
      return <Eye {...props} />;
    case "eyeOff":
      return <EyeOff {...props} />;
    case "download":
      return <Download {...props} />;
    case "print":
      return <Printer {...props} />;
    case "arrowRight":
      return <ArrowRight {...props} />;
    case "home":
      return <Home {...props} />;
    case "chevronDown":
      return <ChevronDown {...props} />;
    case "chevronRight":
      return <ChevronRight {...props} />;
    case "moreHorizontal":
      return <MoreHorizontal {...props} />;
    case "command":
      return <Command {...props} />;
    case "building":
      return <Building2 {...props} />;
    case "wallet":
      return <Wallet {...props} />;
    case "shield":
      return <ShieldCheck {...props} />;
    case "filter":
      return <Filter {...props} />;
    case "calendar":
      return <Calendar {...props} />;
    case "phone":
      return <Phone {...props} />;
    case "edit":
      return <Pencil {...props} />;
  }
}
