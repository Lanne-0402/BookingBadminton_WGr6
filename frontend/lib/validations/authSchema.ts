import { z } from "zod";

const VN_PHONE_REGEX = /^(0|\+84)[35789]\d{8}$/;
const PASSWORD_STRENGTH_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{6,}$/;

export const loginSchema = z.object({
  email: z.string().trim().min(1, "Email không được để trống").email("Email không đúng định dạng"),
  password: z.string().min(1, "Mật khẩu không được để trống"),
});

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Họ tên tối thiểu 2 ký tự")
      .max(100, "Họ tên tối đa 100 ký tự"),
    email: z
      .string()
      .trim()
      .min(1, "Email không được để trống")
      .email("Email không đúng định dạng"),
    phone: z
      .string()
      .trim()
      .min(1, "Số điện thoại bắt buộc để chủ sân liên hệ xác nhận")
      .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)"),
    password: z
      .string()
      .regex(
        PASSWORD_STRENGTH_REGEX,
        "Mật khẩu tối thiểu 6 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số"
      ),
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Họ tên tối thiểu 2 ký tự")
    .max(100, "Họ tên tối đa 100 ký tự"),
  phone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại Việt Nam không hợp lệ (VD: 0912345678)"),
  avatar: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || /^https?:\/\/.+/.test(val),
      "Avatar phải là đường dẫn URL hợp lệ (http:// hoặc https://)"
    ),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    newPassword: z
      .string()
      .regex(
        PASSWORD_STRENGTH_REGEX,
        "Mật khẩu mới tối thiểu 6 ký tự, gồm ít nhất 1 chữ cái và 1 chữ số"
      ),
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới"),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Mật khẩu mới không được trùng mật khẩu hiện tại",
    path: ["newPassword"],
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmNewPassword"],
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
