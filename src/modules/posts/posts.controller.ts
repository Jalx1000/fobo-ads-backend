import { Request, Response } from 'express';
import { PostsService } from './posts.service';
import { logger } from '../../core/utils/logger';

export class PostsController {
  private postsService: PostsService;

  constructor() {
    this.postsService = new PostsService();
  }

  public syncPosts = async (req: Request, res: Response): Promise<void> => {
    try {
      const { start, end, client } = req.query;
      const result = await this.postsService.syncPosts(
        start  as string | undefined,
        end    as string | undefined,
        client as string | undefined,
      );
      res.status(200).json(result);
    } catch (error: any) {
      logger.error(`Error in PostsController.syncPosts: ${error.message}`);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };

  public clients = async (_req: Request, res: Response): Promise<void> => {
    try {
      const clients = await this.postsService.getClients();
      res.status(200).json(clients);
    } catch (error: any) {
      logger.error(`Error in PostsController.clients: ${error.message}`);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };
}
