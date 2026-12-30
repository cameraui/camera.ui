import { UsersQuery } from '@/api/routes/users.js';

export function useUserOptions(others: () => boolean) {
  const { user } = useAuthStore();
  const usersQuery = new UsersQuery();
  const { data: usersData } = usersQuery.getUsersQuery({ page: 1, pageSize: -1 });

  const userOptions = computed(() => {
    const users = others() || !user ? (usersData.value?.result ?? []) : [user];
    return users.map(({ username }) => ({ label: username, value: username }));
  });

  return { userOptions };
}
