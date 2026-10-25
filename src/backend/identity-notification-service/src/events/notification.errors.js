export class NonRetryableNotificationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NonRetryableNotificationError';
  }
}

export default NonRetryableNotificationError;
