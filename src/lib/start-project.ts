/**
 * Where every "start a project" button leads. The parameter tells the contact
 * form to open on "project inquiry"; without it the form opened on "general
 * question" and a project request arrived filed as one.
 */
export const SUBJECT_PARAM = "subject";
export const PROJECT_SUBJECT = "project";
export const START_PROJECT_HREF = `/contact?${SUBJECT_PARAM}=${PROJECT_SUBJECT}`;
