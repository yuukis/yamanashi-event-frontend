import { handleMetricsRequest, type MetricsEnv } from '../../shared/metrics';

// 使われ方の計測(#158)の受け口。処理は shared/metrics.ts。
export const onRequestPost: PagesFunction<MetricsEnv> = ({ request, env, waitUntil }) =>
  handleMetricsRequest(request, { env, waitUntil: (promise) => waitUntil(promise) });
