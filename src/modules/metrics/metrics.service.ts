import { MetricsRepository } from './metrics.repository';
import { logger } from '../../core/utils/logger';

export class MetricsService {
  async getMetrics(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getMetrics(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getMetrics', error);
      throw error;
    }
  }

  async getSummary(filters: {
    client?: string;
    source?: string;
    platform?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getSummary(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getSummary', error);
      throw error;
    }
  }

  async getOrganicMetrics(filters: {
    client?: string;
    source?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getOrganicMetrics(filters);
    } catch (error) {
      logger.error('Error in MetricsService.getOrganicMetrics', error);
      throw error;
    }
  }

  async getPosts(filters: {
    client?: string;
    source?: string;
    type?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
  }) {
    try {
      return await MetricsRepository.getPosts(filters);
    } catch (error: any) {
      logger.error('Error in MetricsService.getPosts', error);
      throw error;
    }
  }

  async getClients() {
    try {
      return await MetricsRepository.getClients();
    } catch (error: any) {
      logger.error('Error in MetricsService.getClients', error);
      throw error;
    }
  }
}
