import axios from 'axios';
import axiosRetry from 'axios-retry';
import { logger } from './logger';

export const createAxiosClient = (baseURL: string, timeout = 10000) => {
  const client = axios.create({
    baseURL,
    timeout,
  });

  axiosRetry(client, {
    retries: 3,
    retryDelay: (retryCount) => {
      logger.warn(`API request failed, retrying... (${retryCount})`);
      return retryCount * 1000;
    },
    retryCondition: (error) => {
      // Retry on network errors or 5xx status codes
      return (
        axiosRetry.isNetworkOrIdempotentRequestError(error) ||
        (error.response?.status ? error.response.status >= 500 : false)
      );
    },
  });

  return client;
};
