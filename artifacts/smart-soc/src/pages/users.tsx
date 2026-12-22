import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Edit, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { useGetUsers, useUpdateUser, useDeleteUser, getGetUsersQueryKey } from '@workspace/api-client-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';

export default function UsersPage() {
  const [search, setSearch] = useState('');
  const { data: users, isLoading } = useGetUsers();
  const updateMutation = useUpdateUser();
  const deleteMutation = useDeleteUser();
  const queryClient = useQueryClient();

  const handleToggleActive = (userId: number, currentStatus: boolean) => {
    updateMutation.mutate(
      { id: userId, data: { isActive: !currentStatus } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey() });
          toast.success('User status updated');
        },
        onError: () => {
          toast.error('Failed to update user');
        },
      }
    );
  };

  const handleDelete = (userId: number) => {
    if (!confirm('Are you sure you want to delete this user?')) return;

    deleteMutation.mutate(
      { id: userId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetUsersQueryKey() });
          toast.success('User deleted');
        },
        onError: () => {
          toast.error('Failed to delete user');
        },
      }
    );
  };

  const filteredUsers = users?.filter(
    (user) =>
      user.name.toLowerCase().includes(search.toLowerCase()) ||
      user.email.toLowerCase().includes(search.toLowerCase())
  );

  const roleColors = {
    admin: 'bg-red-500/20 text-red-300 border-red-500/30',
    manager: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    analyst: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
        <p className="text-muted-foreground mt-1">
          {users?.length || 0} total users
        </p>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
              data-testid="input-search-users"
            />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">Loading users...</div>
          ) : filteredUsers && filteredUsers.length > 0 ? (
            <div className="space-y-3">
              {filteredUsers.map((user) => {
                const initials = user.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2);

                return (
                  <div
                    key={user.id}
                    className="p-4 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                    data-testid={`user-${user.id}`}
                  >
                    <div className="flex items-center gap-4">
                      <Avatar className="w-10 h-10">
                        <AvatarFallback className="bg-primary text-primary-foreground text-sm">
                          {initials}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-sm">{user.name}</h3>
                          <Badge
                            variant="outline"
                            className={`text-xs uppercase ${roleColors[user.role]}`}
                          >
                            {user.role}
                          </Badge>
                          {!user.isActive && (
                            <Badge variant="secondary" className="text-xs">
                              Inactive
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{user.email}</p>
                        {user.lastLogin && (
                          <p className="text-xs text-muted-foreground mt-1">
                            Last login: {format(new Date(user.lastLogin), 'MMM dd, yyyy, h:mm a')}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Active</span>
                          <Switch
                            checked={user.isActive !== false}
                            onCheckedChange={() =>
                              handleToggleActive(user.id, user.isActive !== false)
                            }
                            disabled={updateMutation.isPending}
                            data-testid={`switch-active-${user.id}`}
                          />
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(user.id)}
                          disabled={deleteMutation.isPending}
                          data-testid={`button-delete-${user.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No users found
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
