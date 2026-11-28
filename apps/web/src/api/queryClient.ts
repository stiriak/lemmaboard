/**
 * The one TanStack Query client of the app: it holds everything loaded from the server.
 * In its own module so code outside React (the page saver) can reach it too.
 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient();
