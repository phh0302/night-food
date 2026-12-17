const vnd = new Intl.NumberFormat('vi-VN');

/** 45000 → "45.000đ" */
export const formatVnd = (n: number) => `${vnd.format(n)}đ`;
