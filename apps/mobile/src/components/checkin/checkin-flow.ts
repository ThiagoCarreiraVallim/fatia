/** O fluxo do check-in mora no api-client, comum à web e ao app (#390). */
export {
  FOREIGN_QR_NOTICE,
  CHECKIN_SCANNING,
  checkinReducer,
  checkinErrorMessage,
  checkinResultTitle,
  checkinFromLink,
  type CheckinState,
  type CheckinEvent,
} from '@fatia/api-client';
