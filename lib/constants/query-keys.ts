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

export const AUTH_QUERY = {
  SIGN_IN: "auth/sign-in",
  SIGN_UP: "auth/sign-up",
  SIGN_OUT: "auth/sign-out",
  FORGOT_PASSWORD: "auth/forgot-password",
  VERIFY_OTP: "auth/verify-otp",
  SET_PASSWORD: "auth/set-password",
  CHANGE_PASSWORD: "auth/change-password",
} as const
