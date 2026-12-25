import kit from "../../data/stats/elsewhere.json";

export const GET = () => new Response(JSON.stringify(kit), { headers: { "Content-Type": "application/json" } });
