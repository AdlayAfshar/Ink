from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from backend.app.modules.auth.security import BCRYPT_MAX_PASSWORD_BYTES


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, password: str) -> str:
        # max_length counts characters; bcrypt's limit is in bytes, and
        # non-ASCII characters take more than one byte in UTF-8.
        if len(password.encode("utf-8")) > BCRYPT_MAX_PASSWORD_BYTES:
            raise ValueError(
                f"Password must be at most {BCRYPT_MAX_PASSWORD_BYTES} bytes "
                "when UTF-8 encoded"
            )

        return password


# Replaced by OAuth2PasswordRequestForm (form data), so this schema is no longer needed.
# class UserLogin(BaseModel):
#     email: EmailStr
#     password: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
