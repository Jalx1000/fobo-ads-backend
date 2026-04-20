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
      const result = await this.postsService.syncPosts();
      res.status(200).json(result);
    } catch (error: any) {
      logger.error(`Error in PostsController.syncPosts: ${error.message}`);
      res.status(500).json({ error: error.message || 'Internal Server Error' });
    }
  };
}
