/** Single source for contact topics: DB enum, API validation and the web form. No imports, safe for browsers. */
export const contactTopics = [
  "question",
  "prayer",
  "testimony",
  "invitation",
  "other",
  "partnership",
] as const;
export type ContactTopic = (typeof contactTopics)[number];

/** Display name of each topic, shared by the web form and the admin inbox. */
export const contactTopicLabels: Record<ContactTopic, string> = {
  question: "A question",
  prayer: "A prayer request",
  testimony: "A testimony",
  invitation: "Invitation to minister",
  other: "Other",
  partnership: "Partnership",
};

/** Topics a visitor can pick on the contact form; partnership requests come from the partner page. */
export const contactFormTopics = contactTopics.filter(
  (t): t is Exclude<ContactTopic, "partnership"> => t !== "partnership",
);

/** Partner types offered on the partner page, in display order. */
export const partnerTypes = ["Prayer Partners", "Prosperity Partners", "Project Partners"] as const;
export type PartnerType = (typeof partnerTypes)[number];
