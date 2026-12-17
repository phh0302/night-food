import { normalizeVnPhone } from './phone';

describe('normalizeVnPhone', () => {
  it.each([
    ['0912345678', '0912345678'],
    ['+84912345678', '0912345678'],
    ['84912345678', '0912345678'],
    ['091 234 5678', '0912345678'],
    ['091.234.5678', '0912345678'],
    ['0387654321', '0387654321'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeVnPhone(input)).toBe(expected);
  });

  it.each(['12345', '0212345678', '091234567', '09123456789', 'abc'])('từ chối %s', (input) => {
    expect(normalizeVnPhone(input)).toBeNull();
  });
});
