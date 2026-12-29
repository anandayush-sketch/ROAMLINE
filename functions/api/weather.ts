// Cloudflare Pages Function wrapper: /api/weather
// Delegates to the shared Worker handler so both Workers and Pages deployments work cleanly.
import { handleWeatherRequest } from '../../worker/index';

interface Env {
  VITE_GOOGLE_MAPS_API_KEY?: string;
}

export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
  return handleWeatherRequest(context.request, context.env.VITE_GOOGLE_MAPS_API_KEY);
};
