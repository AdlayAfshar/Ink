import { Route, Routes } from "react-router";

import "./App.css";
import { RequireAuth } from "./auth/RequireAuth";
import { Layout } from "./components/Layout";
import { AccountPage } from "./pages/AccountPage";
import { GlossaryDetailPage } from "./pages/GlossaryDetailPage";
import { GlossaryPage } from "./pages/GlossaryPage";
import { ListsPage } from "./pages/ListsPage";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ReviewPage } from "./pages/ReviewPage";
import { SearchPage } from "./pages/SearchPage";

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<SearchPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />

        <Route element={<RequireAuth />}>
          <Route path="glossary" element={<GlossaryPage />} />
          <Route path="glossary/lists" element={<ListsPage />} />
          <Route path="glossary/lists/:listId" element={<ListsPage />} />
          <Route path="glossary/lists/:listId/words/:id" element={<GlossaryDetailPage />} />
          <Route path="glossary/:id" element={<GlossaryDetailPage />} />
          <Route path="review" element={<ReviewPage />} />
          <Route path="account" element={<AccountPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
