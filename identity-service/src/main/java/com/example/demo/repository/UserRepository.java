package com.example.demo.repository;

import com.example.demo.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import org.w3c.dom.stylesheets.LinkStyle;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String >,
        org.springframework.data.jpa.repository.JpaSpecificationExecutor<User> {
    Optional<User> findByEmailAndVerifiedIsTrue(String email );
    boolean existsByEmail(String email);

    // Cùng 1 email có thể có 1 tài khoản khách hàng + 1 tài khoản tài xế riêng biệt
    List<User> findAllByEmailAndVerifiedIsTrue(String email);

    @org.springframework.data.jpa.repository.Query(
            "SELECT COUNT(u) > 0 FROM User u JOIN u.roles r WHERE u.email = :email AND r = :role")
    boolean existsByEmailAndRole(@org.springframework.data.repository.query.Param("email") String email,
                                 @org.springframework.data.repository.query.Param("role") com.example.demo.enums.Role role);
    List<User> findAllByIdIn(List<String> ids);

    // ===== ADM-FEAT-04: Lọc người nhận thông báo phát sóng =====
    @org.springframework.data.jpa.repository.Query("SELECT u.id FROM User u")
    List<String> findAllIds();

    @org.springframework.data.jpa.repository.Query("SELECT DISTINCT u.id FROM User u JOIN u.roles r WHERE r = :role")
    List<String> findIdsByRole(@org.springframework.data.repository.query.Param("role") com.example.demo.enums.Role role);
}
