// Sign-up stores 'user' / 'worker'; older records use the long labels.
export const isProfessional = (role?: string) => ['worker', 'engineer', 'Work as a Professional'].includes(role ?? '');
export const isCustomer = (role?: string) => ['user', 'customer', 'Hire a professional'].includes(role ?? '');
