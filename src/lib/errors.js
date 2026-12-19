const RULES = [
  [/token has expired|otp.*(expired|invalid)|invalid.*(otp|token)/i, 'That code is wrong or has expired. Check the email or send a new code.'],
  [/error sending .*email|smtp/i, 'We couldn’t send your code email right now. Please try again in a minute.'],
  [/email.*rate limit|over_email_send_rate_limit/i, 'Too many emails sent. Wait a few minutes before asking for another code.'],
  [/invalid login credentials/i, 'Email or password is incorrect.'],
  [/email not confirmed/i, 'Confirm your email first. Enter the code we emailed you.'],
  [/already registered/i, 'An account with this email already exists. Log in instead.'],
  [/password should be/i, 'Use a password with at least 6 characters.'],
  [/database error saving new user/i, 'That username is taken or reserved. Pick another one.'],
  [/rate limit|too many/i, 'Too many attempts. Wait a minute and try again.'],
  [/network request failed|failed to fetch/i, 'No connection. Check your internet and try again.'],
  [/row-level security|not allowed/i, 'You don’t have permission to do that.'],
];

export function friendlyError(e) {
  const msg = e?.message || String(e || '');
  for (const [re, text] of RULES) if (re.test(msg)) return text;
  return msg || 'Something went wrong. Try again.';
}
