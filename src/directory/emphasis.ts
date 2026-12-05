// Categories shown in bold wherever members, admins and managers pick or browse a category.
export const boldGroups: string[] = [];
export const boldServices = ['women-seeking-men'];
export const isBoldGroup = (name: string) => boldGroups.includes(name);
export const isBoldService = (slug: string) => boldServices.includes(slug);
