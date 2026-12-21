import groups from "../../../data/bengaluru-aliases.json" with { type: "json" };

const variants = new Map(Object.entries(groups));
export const businessAliases = (name: string): string[] => variants.get(name) ?? [];
