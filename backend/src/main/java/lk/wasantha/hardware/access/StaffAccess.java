package lk.wasantha.hardware.access;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class StaffAccess {
    @Bean
    UserDetailsService staff(@Value("${shop.staff-user}") String username,
                             @Value("${shop.staff-password}") String password) {
        if (password.isBlank() || username.isBlank()) {
            throw new IllegalStateException("Configure staff credentials before starting the service.");
        }
        var user = User.withUsername(username)
                .password("{bcrypt}" + new BCryptPasswordEncoder().encode(password))
                .roles("STAFF").build();
        return new InMemoryUserDetailsManager(user);
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/", "/index.html", "/index.txt", "/request", "/request/**",
                                "/staff", "/staff/**", "/quote", "/quote/**", "/_next/**", "/images/**", "/fonts/**", "/favicon.png").permitAll()
                        .requestMatchers("/api/staff/**").hasRole("STAFF")
                        .requestMatchers(HttpMethod.GET, "/api/session", "/api/materials", "/api/customer/quote").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/requests", "/api/customer/accept").permitAll()
                        .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                        .anyRequest().denyAll())
                .requestCache(cache -> cache.disable())
                .exceptionHandling(errors -> errors.authenticationEntryPoint((req, res, ex) -> res.setStatus(401)))
                .formLogin(form -> form.loginProcessingUrl("/api/staff/login")
                        .successHandler((req, res, auth) -> res.setStatus(204))
                        .failureHandler((req, res, ex) -> res.setStatus(401)).permitAll())
                .logout(logout -> logout.logoutUrl("/api/staff/logout")
                        .logoutSuccessHandler((req, res, auth) -> res.setStatus(204)))
                .build();
    }
}
