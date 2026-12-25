import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.teacherjiu.comhwal",
  appName: "지우쌤 컴활 필기",
  webDir: "www",
  android: {
    allowMixedContent: false,
    // Android 15+ 는 화면을 내비게이션 바 밑까지 강제로 그림 → 웹뷰를 시스템 바 안쪽에 배치
    adjustMarginsForEdgeToEdge: "auto",
  },
  ios: {
    contentInset: "automatic",
    scrollEnabled: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: "#f4f6f9",
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: "ic_stat_icon_config_sample",
      iconColor: "#2563eb",
    },
  },
};

export default config;
