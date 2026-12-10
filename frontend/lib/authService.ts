import api from "@/lib/api";
import type { ApiResponse, AuthPayload, AuthTokens, User } from "@/types";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from "@/lib/validations/authSchema";

export const authService = {
  register: async (payload: Omit<RegisterInput, "confirmPassword">) => {
    const { data } = await api.post<ApiResponse<AuthPayload>>("/auth/register", payload);
    return data;
  },

  login: async (payload: LoginInput) => {
    const { data } = await api.post<ApiResponse<AuthPayload>>("/auth/login", payload);
    return data;
  },

  logout: async () => {
    const { data } = await api.post<ApiResponse<null>>("/auth/logout");
    return data;
  },

  getMe: async () => {
    const { data } = await api.get<ApiResponse<User>>("/auth/me");
    return data.data;
  },

  updateMe: async (payload: UpdateProfileInput) => {
    const { data } = await api.put<ApiResponse<User>>("/auth/me", payload);
    return data;
  },

  changePassword: async (payload: Omit<ChangePasswordInput, "confirmNewPassword">) => {
    const { data } = await api.patch<ApiResponse<AuthTokens>>("/auth/change-password", payload);
    return data;
  },
};
