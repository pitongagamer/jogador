import { servePush } from "../../server/push.mjs";
export const onRequest = ({ request, env }) => servePush(request, env);
