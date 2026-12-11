import type { en } from "./en";

type CatalogShape<T> = {
  [Key in keyof T]: T[Key] extends string ? string : CatalogShape<T[Key]>;
};

export const he = {
  language: {
    sectionTitle: "שפה",
    sectionDescription: "בחירת שפת הממשק בדפדפן הזה.",
    fieldLabel: "שפת הממשק",
    english: "אנגלית",
    hebrew: "עברית",
    changedAnnouncement: "שפת הממשק הוחלפה ל{{language}}.",
  },
  foundation: {
    interpolatedGreeting: "שלום, {{name}}.",
  },
} as const satisfies CatalogShape<typeof en>;
