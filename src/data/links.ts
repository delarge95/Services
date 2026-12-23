export const links = {
  email: "3d@alexwoodcock.me",
  cv: "/cv" /* página con variantes + impresión A4 (2026-09-30) */,
  portfolio: "https://services.alexwoodcock.me/cotizador/" /* temporal (usuario 2026-09-30): cotizador + TwinSight */,
  linkedIn: "https://www.linkedin.com/in/alexander-woodcock-0132382a6/",
  githubProfile: "https://github.com/delarge95",
  artStation: "https://www.artstation.com/alexanderwoodcocksalomon3",
  twinsightGithub: "https://github.com/delarge95/Twinsight-X500",
  twinsightDemo: "[DEMO_VIDEO_URL]",
  twinsightLiveDemo: "https://twinsight.alexwoodcock.me/" /* landing oficial con el visor (2026-09-30) */,
  humanArtStation: "[ARTSTATION_HUMAN_BREAKDOWN_URL]",
  araGithub: "[ARA_GITHUB_URL]"
} as const;

export const isPlaceholderLink = (href: string) => href.startsWith("[") && href.endsWith("]");
