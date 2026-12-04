/** Query/mutation keys, one group per API area. Keys are the first element of every query key array. */
export const SOCIETY_QUERY = {
  LIST: "societies/list",
  CREATE: "societies/create",
  UPDATE: "societies/update",
  UPDATE_STATUS: "societies/update-status",
  ADD_ADMIN: "societies/add-admin",
  UPDATE_ADMIN: "societies/update-admin",
  RESEND_ADMIN_INVITATION: "societies/resend-admin-invitation",
} as const

export const MEMBER_QUERY = {
  LIST: "members/list",
  INVITE: "members/invite",
  RESEND_INVITATION: "members/resend-invitation",
  JOIN_LINK: "members/join-link",
  UPDATE_JOIN_LINK: "members/update-join-link",
  REGENERATE_JOIN_LINK: "members/regenerate-join-link",
  JOIN: "members/join",
} as const

export const REQUEST_QUERY = {
  MY_HOUSE: "requests/my-house",
  REQUEST_HOUSE: "requests/request-house",
  LIST: "requests/list",
  RAISE: "requests/raise",
  REVIEW: "requests/review",
  EDIT: "requests/edit",
} as const

export const AUTH_QUERY = {
  SIGN_IN: "auth/sign-in",
  SIGN_UP: "auth/sign-up",
  SIGN_OUT: "auth/sign-out",
  FORGOT_PASSWORD: "auth/forgot-password",
  VERIFY_OTP: "auth/verify-otp",
  SET_PASSWORD: "auth/set-password",
  CHANGE_PASSWORD: "auth/change-password",
} as const

export const COMPLAINT_QUERY = {
  LIST: "complaints/list",
  RAISE: "complaints/raise",
  UPDATE: "complaints/update",
} as const
