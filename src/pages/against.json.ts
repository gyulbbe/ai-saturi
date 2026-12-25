import counted from "../../data/stats/against.json";
import { pack, type Counted } from "../lib/against";

export const GET = () => new Response(JSON.stringify(pack(counted as unknown as Counted)), { headers: { "Content-Type": "application/json" } });
